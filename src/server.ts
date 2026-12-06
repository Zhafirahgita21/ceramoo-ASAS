import "dotenv/config";
import app from "./app";
import pool from "./config/db";

const PORT = process.env.PORT || 3000;

// Cek koneksi database sebelum menyalakan server
pool
  .getConnection()
  .then((connection) => {
    connection.release();

    app.listen(PORT, () => {
      console.log(`Server berjalan di http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Gagal terhubung ke database:", err.message);
    process.exit(1);
  });