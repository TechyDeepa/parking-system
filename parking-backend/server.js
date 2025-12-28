const QRCode = require("qrcode");
const express = require("express");
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcryptjs");
const pool = require("./db");

const app = express();
app.use(cors());
app.use(express.json());

/* ================== HELPERS ================== */
function calculateAmount(vehicleType, entryTime) {
  const now = new Date();
  const entry = new Date(entryTime);
  const diffHours = (now - entry) / (1000 * 60 * 60);

  if (vehicleType === "bike") return Math.ceil(diffHours / 12) * 15;
  if (vehicleType === "cycle") return Math.ceil(diffHours / 12) * 10;
  if (vehicleType === "car")
    return diffHours <= 12 ? 75 : Math.ceil(diffHours / 24) * 150;

  return 0;
}

function endOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59);
}

/* ================== RECEIPT HEADER ================== */
async function getReceiptHeader() {
  const keys = ["parking_board_name", "parking_stand_name", "parking_address"];
  const header = {};

  for (const key of keys) {
    const r = await pool.query(
      "SELECT value FROM admin_settings WHERE key=$1",
      [key]
    );
    header[key] = r.rows[0]?.value || "";
  }

  return {
    name: header.parking_board_name,
    subtitle: header.parking_stand_name,
    address: header.parking_address,
  };
}

/* ================== ADMIN PIN MIDDLEWARE ================== */
async function requireAdminPin(req, res, next) {
  const pin = req.headers["x-admin-pin"];
  if (!pin) return res.status(401).json({ message: "Admin PIN required" });

  const r = await pool.query(
    "SELECT value FROM admin_settings WHERE key='admin_pin_hash'"
  );
  if (!r.rows.length)
    return res.status(500).json({ message: "Admin PIN not configured" });

  const valid = await bcrypt.compare(pin, r.rows[0].value);
  if (!valid) return res.status(403).json({ message: "Invalid PIN" });

  next();
}

/* ================== ENTRY (DAILY TOKEN) ================== */
app.post("/entry", async (req, res) => {
  const {
    vehicle_number,
    vehicle_type,
    phone_number = null,
    entry_paid_amount = 0,
    entry_payment_mode = null,
  } = req.body;

  try {
    const passCheck = await pool.query(
      "SELECT 1 FROM monthly_passes WHERE vehicle_number=$1 AND status='ACTIVE'",
      [vehicle_number]
    );
    if (passCheck.rows.length > 0) {
      return res.status(400).json({
        error: "Monthly pass vehicle. Use pass scan only.",
      });
    }

    let vehicle = await pool.query(
      "SELECT id FROM vehicles WHERE vehicle_number=$1",
      [vehicle_number]
    );

    if (!vehicle.rows.length) {
      vehicle = await pool.query(
        `INSERT INTO vehicles(vehicle_number,vehicle_type)
         VALUES ($1,$2) RETURNING id`,
        [vehicle_number, vehicle_type]
      );
    }

    const token = uuidv4();

    await pool.query(
      `INSERT INTO parking_entries
       (vehicle_id, token, phone_number, entry_paid_amount, entry_payment_mode, is_active)
       VALUES ($1,$2,$3,$4,$5,true)`,
      [
        vehicle.rows[0].id,
        token,
        phone_number,
        entry_paid_amount,
        entry_payment_mode,
      ]
    );

    const header = await getReceiptHeader();
    const qrCode = await QRCode.toDataURL(JSON.stringify({ token }));

    res.json({
      receipt_header: header,
      token,
      vehicle_number,
      vehicle_type,
      entry_time: new Date(),
      entry_paid_amount,
      entry_payment_mode,
      qr_code: qrCode,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Entry failed" });
  }
});

/* ================== MONTHLY PASS CREATE ================== */
app.post("/api/monthly-pass/create", async (req, res) => {
  const { vehicle_number, vehicle_type, owner_name, phone } = req.body;

  try {
    const active = await pool.query(
      "SELECT id FROM monthly_passes WHERE vehicle_number=$1 AND status='ACTIVE'",
      [vehicle_number]
    );
    if (active.rows.length > 0)
      return res.json({ message: "Active pass already exists" });

    const seq = await pool.query(
      "SELECT COALESCE(MAX(display_pass_id),0)+1 AS next FROM monthly_passes"
    );

    const displayPassId = seq.rows[0].next;
    const internalPassId = uuidv4();

    const start = new Date();
    const expiry = endOfMonth(start);

    const price = await pool.query(
      "SELECT value FROM admin_settings WHERE key='monthly_pass_price'"
    );

    await pool.query(
      `INSERT INTO monthly_passes
       (pass_id, display_pass_id, vehicle_number, vehicle_type, owner_name, phone,
        start_date, expiry_date, amount, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'ACTIVE')`,
      [
        internalPassId,
        displayPassId,
        vehicle_number,
        vehicle_type,
        owner_name,
        phone,
        start,
        expiry,
        price.rows[0].value,
      ]
    );

    const header = await getReceiptHeader();
    const qrCode = await QRCode.toDataURL(
      JSON.stringify({ pass_id: internalPassId })
    );

    res.json({
      receipt_header: header,
      receipt_type: "MONTHLY_NEW",
      receipt: {
        pass_id: displayPassId.toString().padStart(3, "0"),
        vehicle_number,
        vehicle_type,
        owner_name,
        valid_till: expiry,
        amount: price.rows[0].value,
        qr_code: qrCode,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Monthly pass creation failed" });
  }
});

/* ================== MONTHLY PASS SCAN ================== */
app.post("/api/monthly-pass/scan", async (req, res) => {
  const { pass_id, display_pass_id, vehicle_number } = req.body;

  try {
    let r;

    if (pass_id) {
      r = await pool.query(
        "SELECT * FROM monthly_passes WHERE pass_id=$1 ORDER BY expiry_date DESC LIMIT 1",
        [pass_id]
      );
    } else if (display_pass_id) {
      r = await pool.query(
        "SELECT * FROM monthly_passes WHERE display_pass_id=$1 ORDER BY expiry_date DESC LIMIT 1",
        [display_pass_id]
      );
    } else if (vehicle_number) {
      r = await pool.query(
        "SELECT * FROM monthly_passes WHERE vehicle_number=$1 ORDER BY expiry_date DESC LIMIT 1",
        [vehicle_number]
      );
    } else {
      return res.json({ status: "INVALID", badge: "RED", message: "No input" });
    }

    if (!r.rows.length) {
      return res.json({
        status: "INVALID",
        badge: "RED",
        message: "Monthly Pass Not Found",
      });
    }

    const pass = r.rows[0];
    const today = new Date();
    const expiry = new Date(pass.expiry_date);
    const daysLeft = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));

    if (pass.status !== "ACTIVE" || daysLeft < 0) {
      return res.json({
        status: "EXPIRED",
        badge: "RED",
        message: "Monthly Pass Expired",
        pass,
      });
    }

    if (daysLeft <= 3) {
      return res.json({
        status: "ACTIVE",
        badge: "YELLOW",
        message: `Expires in ${daysLeft} day(s)`,
        pass,
      });
    }

    res.json({
      status: "ACTIVE",
      badge: "GREEN",
      message: "Monthly Pass Valid",
      pass,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Monthly pass scan failed" });
  }
});

/* ================== EXIT LOOKUP ================== */
app.post("/exit/lookup", async (req, res) => {
  let { token, vehicle_number } = req.body;

  if (token) {
    try {
      token = JSON.parse(token).token;
    } catch {}
  }

  try {
    /* ===== ALREADY EXITED ===== */
    if (token) {
      const exited = await pool.query(
        `SELECT pe.*, v.vehicle_number, v.vehicle_type,
                px.amount AS paid_at_exit, px.exit_time
         FROM parking_entries pe
         JOIN vehicles v ON pe.vehicle_id = v.id
         JOIN parking_exits px ON px.entry_id = pe.id
         WHERE pe.token = $1 AND pe.is_active = false`,
        [token]
      );

      if (exited.rows.length) {
        const e = exited.rows[0];
        const total = calculateAmount(e.vehicle_type, e.entry_time);

        return res.json({
          already_paid: true,
          token: e.token,
          vehicle_number: e.vehicle_number,
          vehicle_type: e.vehicle_type,
          entry_time: e.entry_time,
          exit_time: e.exit_time,
          total_amount: total,
          paid_at_entry: Number(e.entry_paid_amount || 0),
          paid_at_exit: Number(e.paid_at_exit || 0),
          balance_amount: 0,
        });
      }
    }

    /* ===== ACTIVE ENTRY ===== */
    const active = await pool.query(
      `SELECT pe.*, v.vehicle_number, v.vehicle_type
       FROM parking_entries pe
       JOIN vehicles v ON pe.vehicle_id = v.id
       WHERE pe.is_active = true
       AND (
         ($1 IS NOT NULL AND pe.token = $1)
         OR
         ($2 IS NOT NULL AND v.vehicle_number = $2)
       )
       ORDER BY pe.entry_time DESC
       LIMIT 1`,
      [token || null, vehicle_number || null]
    );

    if (!active.rows.length)
      return res.status(404).json({ message: "No active entry found" });

    const e = active.rows[0];
    const total = calculateAmount(e.vehicle_type, e.entry_time);
    const paid = Number(e.entry_paid_amount || 0);

    res.json({
      already_paid: false,
      entry_id: e.id,
      token: e.token,
      vehicle_number: e.vehicle_number,
      vehicle_type: e.vehicle_type,
      entry_time: e.entry_time,
      exit_time: new Date(),
      total_amount: total,
      paid_at_entry: paid,
      paid_at_exit: 0,
      balance_amount: Math.max(total - paid, 0),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Exit lookup failed" });
  }
});

/* ================== ADMIN LOGIN ================== */
app.post("/admin/login", async (req, res) => {
  const { pin } = req.body;

  const r = await pool.query(
    "SELECT value FROM admin_settings WHERE key='admin_pin_hash'"
  );
  if (!r.rows.length) return res.json({ success: false });

  const valid = await bcrypt.compare(pin, r.rows[0].value);
  res.json({ success: valid });
});

/* ================== ADMIN PROFILE ================== */
app.get("/admin/profile", requireAdminPin, async (req, res) => {
  const keys = ["parking_board_name", "parking_stand_name", "parking_address"];
  const data = {};

  for (const key of keys) {
    const r = await pool.query(
      "SELECT value FROM admin_settings WHERE key=$1",
      [key]
    );
    data[key] = r.rows[0]?.value || "";
  }
  res.json(data);
});

app.put("/admin/profile", requireAdminPin, async (req, res) => {
  for (const key in req.body) {
    await pool.query(
      `INSERT INTO admin_settings(key,value)
       VALUES ($1,$2)
       ON CONFLICT (key)
       DO UPDATE SET value=$2, updated_at=NOW()`,
      [key, req.body[key]]
    );
  }
  res.json({ success: true });
});

/* ================== VEHICLE HISTORY ================== */
app.get("/admin/vehicle-history", requireAdminPin, async (req, res) => {
  const { vehicle_number } = req.query;

  const r = await pool.query(
    `
    SELECT pe.entry_time,px.exit_time,px.amount,px.payment_mode
    FROM parking_entries pe
    LEFT JOIN parking_exits px ON px.entry_id=pe.id
    JOIN vehicles v ON pe.vehicle_id=v.id
    WHERE v.vehicle_number=$1
    ORDER BY pe.entry_time DESC
    `,
    [vehicle_number]
  );

  res.json(r.rows);
});

/* ================== COLLECTION REPORTS ================== */
app.get("/admin/today-collection", requireAdminPin, async (req, res) => {
  const r = await pool.query(`
    SELECT
      SUM(amount) FILTER (WHERE payment_mode='CASH') AS cash,
      SUM(amount) FILTER (WHERE payment_mode='UPI') AS upi,
      COALESCE(SUM(amount),0) AS total
    FROM parking_exits
    WHERE DATE(exit_time)=CURRENT_DATE
  `);
  res.json(r.rows[0]);
});

app.get("/admin/monthly-collection", requireAdminPin, async (req, res) => {
  const r = await pool.query(`
    SELECT
      SUM(amount) FILTER (WHERE payment_mode='CASH') AS cash,
      SUM(amount) FILTER (WHERE payment_mode='UPI') AS upi,
      COALESCE(SUM(amount),0) AS total
    FROM parking_exits
    WHERE DATE_TRUNC('month',exit_time)=DATE_TRUNC('month',CURRENT_DATE)
  `);
  res.json(r.rows[0]);
});

/* ================== VEHICLES INSIDE ================== */
app.get("/admin/vehicles-inside", requireAdminPin, async (req, res) => {
  const r = await pool.query(`
    SELECT v.vehicle_number,v.vehicle_type,pe.entry_time,
           pe.phone_number,pe.entry_paid_amount,pe.entry_payment_mode
    FROM parking_entries pe
    JOIN vehicles v ON pe.vehicle_id=v.id
    WHERE pe.is_active=true
    ORDER BY pe.entry_time DESC
  `);
  res.json({ vehicles: r.rows });
});

/* ================== CHANGE ADMIN PIN ================== */
app.post("/admin/change-pin", requireAdminPin, async (req, res) => {
  const { oldPin, newPin } = req.body;

  const r = await pool.query(
    "SELECT value FROM admin_settings WHERE key='admin_pin_hash'"
  );
  const valid = await bcrypt.compare(oldPin, r.rows[0].value);
  if (!valid) return res.status(401).json({ message: "Old PIN incorrect" });

  const hash = await bcrypt.hash(newPin, 10);

  await pool.query(
    `INSERT INTO admin_settings(key,value)
     VALUES ('admin_pin_hash',$1)
     ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=NOW()`,
    [hash]
  );

  res.json({ success: true });
});

/* ================== SERVER ================== */
app.listen(5000, () => {
  console.log("Backend running on port 5000 🚀");
});
