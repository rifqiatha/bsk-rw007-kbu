"""Pengujian jalur perintah WhatsApp tanpa token atau koneksi Meta."""
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import Kifayah


class WhatsAppCommandTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_dir.cleanup)
        self.original_database = Kifayah.DATABASE
        self.original_schema_database = Kifayah.SCHEMA_DATABASE
        Kifayah.DATABASE = Path(self.temp_dir.name) / "kifayah-test.sqlite3"
        Kifayah.SCHEMA_DATABASE = None
        self.addCleanup(self.restore_database)
        self.connection = Kifayah.connect_database()
        self.addCleanup(self.connection.close)
        self.connection.execute(
            "INSERT INTO households (family_card_number, head_name, rt, rw, address, members_json) VALUES (?, ?, ?, ?, ?, ?)",
            ("3173070701093348", "KRISNA WIBOWO", "009", "007", "", "[]"),
        )
        self.connection.execute(
            "INSERT INTO contribution_residents (full_name, family_card_number, phone, active) VALUES (?, ?, ?, 1)",
            ("KRISNA WIBOWO", "3173070701093348", "628111111111"),
        )
        self.handler = object.__new__(Kifayah.KifayahHandler)
        self.environment = patch.dict(os.environ, {"WHATSAPP_ADMIN_PHONES": "62881080706410"})
        self.environment.start()
        self.addCleanup(self.environment.stop)

    def restore_database(self):
        Kifayah.DATABASE = self.original_database
        Kifayah.SCHEMA_DATABASE = self.original_schema_database

    def command(self, phone, text):
        return self.handler.process_whatsapp_command(self.connection, phone, text)

    def test_admin_natural_language_records_matching_resident(self):
        result = self.command(
            "62881080706410",
            "Saya atas nama Krisna Wibowo ingin melakukan pembayaran kifayah sebesar Rp 5,000, tolong diproses",
        )
        self.assertIn("Pengajuan iuran", result)
        row = self.connection.execute(
            "SELECT resident_id, amount, source, status, method, period, paid_at FROM contribution_payments"
        ).fetchone()
        self.assertEqual(row["amount"], 5000)
        self.assertEqual(row["source"], "account")
        self.assertEqual(row["status"], "Sedang Direview")
        self.assertEqual(row["method"], "WhatsApp Pengelola")
        self.assertRegex(row["period"], r"^\d{4}-(0[1-9]|1[0-2])$")
        self.assertRegex(row["paid_at"], r"^\d{4}-\d{2}-\d{2}$")

    def test_natural_language_rejects_non_admin(self):
        result = self.command(
            "628822222222",
            "Saya atas nama Krisna Wibowo ingin melakukan pembayaran kifayah sebesar Rp 5,000, tolong diproses",
        )
        self.assertIn("nomor pengelola", result)
        self.assertEqual(self.connection.execute("SELECT COUNT(*) FROM contribution_payments").fetchone()[0], 0)

    def test_natural_language_rejects_ambiguous_name(self):
        self.connection.execute(
            "INSERT INTO households (family_card_number, head_name, rt, rw, address, members_json) VALUES (?, ?, ?, ?, ?, ?)",
            ("3173070701093349", "KRISNA WIBOWO", "010", "007", "", "[]"),
        )
        self.connection.execute(
            "INSERT INTO contribution_residents (full_name, family_card_number, phone, active) VALUES (?, ?, ?, 1)",
            ("KRISNA WIBOWO", "3173070701093349", "628133333333"),
        )
        result = self.command(
            "62881080706410",
            "Saya atas nama Krisna Wibowo ingin melakukan pembayaran kifayah sebesar Rp 5,000, tolong diproses",
        )
        self.assertIn("lebih dari satu", result)
        self.assertEqual(self.connection.execute("SELECT COUNT(*) FROM contribution_payments").fetchone()[0], 0)

    def test_iuran_template_matches_sender_phone(self):
        result = self.command("628111111111", "IURAN#2026-12#2026-12-08#5000#Transfer QRIS")
        self.assertIn("Pengajuan iuran", result)
        self.assertEqual(self.connection.execute("SELECT amount FROM contribution_payments").fetchone()[0], 5000)

    def test_duplicate_period_is_not_recorded_twice(self):
        self.command("628111111111", "IURAN#2026-12#2026-12-08#5000#Transfer QRIS")
        result = self.command("628111111111", "IURAN#2026-12#2026-12-08#5000#Transfer QRIS")
        self.assertIn("sudah tercatat", result)
        self.assertEqual(self.connection.execute("SELECT COUNT(*) FROM contribution_payments").fetchone()[0], 1)

    def test_admin_expense_uses_form_fields(self):
        result = self.command(
            "62881080706410",
            "KELUAR#2026-12-08#200000#Pelayanan Kematian#Pembelian Kain Kafan#1 roll kain kafan",
        )
        self.assertIn("Pengeluaran BSK", result)
        row = self.connection.execute("SELECT title, description, expense, category FROM finance_entries").fetchone()
        self.assertEqual(tuple(row), ("Pembelian Kain Kafan", "1 roll kain kafan", 200000, "Pelayanan Kematian"))

    def test_admin_short_contribution_records_matching_resident(self):
        result = self.command("62881080706410", "Krisna Wibowo 5.000")
        self.assertIn("Pengajuan iuran", result)
        row = self.connection.execute("SELECT amount, method, status FROM contribution_payments").fetchone()
        self.assertEqual(tuple(row), (5000, "WhatsApp Pengelola", "Sedang Direview"))

    def test_admin_two_month_contribution_splits_each_period(self):
        result = self.command("62881080706410", "Krisna Wibowo 10.000 untuk 2 bulan")
        self.assertIn("dibagi menjadi 2 bulan", result)
        rows = self.connection.execute(
            "SELECT period, amount, status FROM contribution_payments ORDER BY period"
        ).fetchall()
        self.assertEqual(len(rows), 2)
        self.assertEqual([row["amount"] for row in rows], [5000, 5000])
        self.assertEqual([row["status"] for row in rows], ["Sedang Direview", "Sedang Direview"])

    def test_two_month_contribution_requires_even_nominal(self):
        result = self.command("62881080706410", "Krisna Wibowo 9.999 untuk 2 bulan")
        self.assertIn("tidak dapat dibagi rata", result)
        self.assertEqual(self.connection.execute("SELECT COUNT(*) FROM contribution_payments").fetchone()[0], 0)

    def test_two_month_contribution_creates_missing_period_when_current_exists(self):
        self.command("62881080706410", "Krisna Wibowo 5.000")
        result = self.command("62881080706410", "Krisna Wibowo 10.000 untuk 2 bulan")
        self.assertIn("dilewati karena sudah tercatat", result)
        self.assertEqual(self.connection.execute("SELECT COUNT(*) FROM contribution_payments").fetchone()[0], 2)

    def test_two_month_contribution_rejects_only_when_all_periods_exist(self):
        self.command("62881080706410", "Krisna Wibowo 10.000 untuk 2 bulan")
        result = self.command("62881080706410", "Krisna Wibowo 10.000 untuk 2 bulan")
        self.assertIn("seluruh periode", result)
        self.assertEqual(self.connection.execute("SELECT COUNT(*) FROM contribution_payments").fetchone()[0], 2)

    def test_admin_short_expense_classifies_kafan(self):
        result = self.command("62881080706410", "200.000 untuk pembelian kain kafan 1 roll")
        self.assertIn("Pengeluaran BSK", result)
        row = self.connection.execute("SELECT title, expense, category FROM finance_entries").fetchone()
        self.assertEqual(tuple(row), ("Pembelian kain kafan 1 roll", 200000, "Pelayanan Kematian"))

    def test_short_commands_reject_non_admin(self):
        result = self.command("628822222222", "Krisna Wibowo 5000")
        self.assertIn("nomor pengelola", result)
        result = self.command("628822222222", "200000 untuk pembelian kain kafan 1 roll")
        self.assertIn("tidak berwenang", result)

    def test_webhook_source_must_match_configured_bot_phone(self):
        with patch.dict(os.environ, {"WHATSAPP_PHONE_NUMBER_ID": "1500873523107629"}):
            self.assertTrue(self.handler.whatsapp_matches_configured_phone({"metadata": {"phone_number_id": "1500873523107629"}}))
            self.assertFalse(self.handler.whatsapp_matches_configured_phone({"metadata": {"phone_number_id": "123456123"}}))

    def test_webhook_without_phone_metadata_remains_compatible(self):
        with patch.dict(os.environ, {"WHATSAPP_PHONE_NUMBER_ID": "1500873523107629"}):
            self.assertTrue(self.handler.whatsapp_matches_configured_phone({"messages": []}))

    def test_graph_version_uses_safe_default(self):
        with patch.dict(os.environ, {"WHATSAPP_GRAPH_API_VERSION": "not-a-version"}):
            self.assertEqual(self.handler.whatsapp_graph_api_version(), "v27.0")
        with patch.dict(os.environ, {"WHATSAPP_GRAPH_API_VERSION": "v27.0"}):
            self.assertEqual(self.handler.whatsapp_graph_api_version(), "v27.0")


if __name__ == "__main__":
    unittest.main(verbosity=2)
