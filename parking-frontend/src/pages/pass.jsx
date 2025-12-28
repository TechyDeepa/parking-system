import { useState, useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import paytmQR from "../assets/paytm-qr.png";

function MonthlyPassPage() {
  /* ================= CREATE PASS ================= */
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [vehicleType, setVehicleType] = useState("car");
  const [ownerName, setOwnerName] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentMode, setPaymentMode] = useState("");
  const [showCreatePayment, setShowCreatePayment] = useState(false);
  const [createResult, setCreateResult] = useState(null);

  /* ================= RENEW PASS ================= */
  const [renewInput, setRenewInput] = useState("");
  const [renewData, setRenewData] = useState(null);
  const [renewVehicle, setRenewVehicle] = useState("");
  const [renewPhone, setRenewPhone] = useState("");
  const [renewPaymentMode, setRenewPaymentMode] = useState("");
  const [showRenewPayment, setShowRenewPayment] = useState(false);
  const [renewResult, setRenewResult] = useState(null);

  const timerRef = useRef(null);

  /* ================= CREATE CONFIRM ================= */
  const confirmCreate = async () => {
    if (!vehicleNumber || !ownerName || !phone) {
      alert("Fill all details");
      return;
    }
    if (!paymentMode) {
      alert("Select payment mode");
      return;
    }

    const res = await fetch("http://192.168.29.97:5000/api/monthly-pass/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vehicle_number: vehicleNumber,
        vehicle_type: vehicleType,
        owner_name: ownerName,
        phone,
      }),
    });

    const data = await res.json();
    if (!data.receipt) {
      alert(data.message || "Pass creation failed");
      return;
    }

    const receipt = {
      ...data.receipt,
      phone,
      vehicle_type: vehicleType,
      payment_mode: paymentMode.toUpperCase(),
    };

    setCreateResult(receipt);
    setTimeout(() => printPassCard(receipt, "Created"), 300);
    timerRef.current = setTimeout(resetCreate, 30000);
  };

  const resetCreate = () => {
    setVehicleNumber("");
    setVehicleType("car");
    setOwnerName("");
    setPhone("");
    setPaymentMode("");
    setShowCreatePayment(false);
    setCreateResult(null);
  };

  /* ================= RENEW PREVIEW ================= */
  const previewRenew = async () => {
    if (!renewInput) {
      alert("Enter Pass ID or Vehicle Number");
      return;
    }

    const payload = isNaN(renewInput)
      ? { vehicle_number: renewInput }
      : { display_pass_id: Number(renewInput) };

    const res = await fetch(
      "http://192.168.29.97:5000/api/monthly-pass/renew/preview",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    const data = await res.json();
    if (!data.pass) {
      alert(data.message || "Pass not found");
      return;
    }

    setRenewData(data);
    setRenewVehicle(data.pass.vehicle_number);
    setRenewPhone(data.pass.phone || "");
  };

  /* ================= RENEW CONFIRM ================= */
  const confirmRenew = async () => {
    if (!renewPaymentMode) {
      alert("Select payment mode");
      return;
    }

    const res = await fetch(
      "http://192.168.29.97:5000/api/monthly-pass/renew/confirm",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_pass_id: renewData.pass.display_pass_id,
          vehicle_number: renewVehicle,
          phone: renewPhone,
          payment_mode: renewPaymentMode.toUpperCase(),
        }),
      }
    );

    const data = await res.json();
    if (!data.receipt) {
      alert(data.message || "Renewal failed");
      return;
    }

    const receipt = {
      ...data.receipt,
      vehicle_number: renewVehicle,
      phone: renewPhone,
      vehicle_type: renewData.pass.vehicle_type,
    };

    setRenewResult(receipt);
    setTimeout(() => printPassCard(receipt, "RENEWED"), 300);
    timerRef.current = setTimeout(resetRenew, 30000);
  };

  const resetRenew = () => {
    setRenewInput("");
    setRenewData(null);
    setRenewVehicle("");
    setRenewPhone("");
    setRenewPaymentMode("");
    setShowRenewPayment(false);
    setRenewResult(null);
  };

  /* ================= PRINT CARD ================= */
  const printPassCard = (r, mode) => {
    const w = window.open("", "_blank");

    w.document.write(`
      <html>
      <head>
        <style>
          body {
            font-family: monospace;
            display: flex;
            justify-content: center;
            margin-top: 20px;
          }
          .card {
            width: 360px;
            border: 2px solid #000;
            padding: 12px;
          }
          .header {
            display: flex;
            justify-content: space-between;
            border-bottom: 1px dashed #000;
            padding-bottom: 6px;
          }
          .title { font-weight: bold; font-size: 14px; }
          .sub { font-size: 11px; }
          .row {
  display: grid;
  grid-template-columns: 130px auto;
  margin: 4px 0;
  font-size: 12px;
}
.label {
  font-weight: bold;
}
          img { width: 90px; }
          .footer {
            text-align: center;
            font-size: 10px;
            margin-top: 6px;
            border-top: 1px dashed #000;
            padding-top: 4px;
          }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="header">
            <div>
              <div class="title">SOUTHERN RAILWAYS</div>
              <div class="sub">EVER GREEN HOMES</div>
              <div class="sub">PARKING STAND PASS CARD</div>
            </div>
            <img src="${r.qr_code}" />
          </div>

          <div class="row"><b>Pass ID</b><span>${r.pass_id}</span></div>
          <div class="row"><b>Name</b><span>${r.owner_name}</span></div>
          <div class="row"><b>Vehicle</b><span>${r.vehicle_number}</span></div>
          <div class="row"><b>Type</b><span>${r.vehicle_type.toUpperCase()}</span></div>
          <div class="row"><b>Phone</b><span>${r.phone}</span></div>
          <div class="row"><b>${mode} On</b><span>${new Date().toLocaleDateString("en-IN")}</span></div>
          <div class="row"><b>Valid Till</b><span>${new Date(
            r.valid_till || r.expiry_date
          ).toLocaleDateString("en-IN")}</span></div>

          <div class="footer">
            Scan daily at entry • Keep safe
          </div>
        </div>
      </body>
      </html>
    `);

    w.document.close();
    w.print();
  };

  /* ================= UI ================= */
  return (
    <div style={{ maxWidth: 500, margin: "auto" }}>
      <h2>Monthly Pass</h2>

      <h3>Create New Pass</h3>
      <input placeholder="Vehicle Number" value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} />
      <select value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
        <option value="car">Car</option>
        <option value="bike">Bike</option>
        <option value="cycle">Cycle</option>
      </select>
      <input placeholder="Owner Name" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
      <input placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />

      {!showCreatePayment && (
        <button style={{ width: "100%" }} onClick={() => setShowCreatePayment(true)}>
          Pay Now
        </button>
      )}

      {showCreatePayment && (
        <>
          <label><input type="radio" value="cash" checked={paymentMode === "cash"} onChange={(e) => setPaymentMode(e.target.value)} /> Cash</label>
          &nbsp;&nbsp;
          <label><input type="radio" value="upi" checked={paymentMode === "upi"} onChange={(e) => setPaymentMode(e.target.value)} /> UPI</label>
          {paymentMode === "upi" && <img src={paytmQR} width="180" />}
          <button onClick={confirmCreate} style={{ width: "100%", marginTop: 10 }}>
            Confirm & Generate Pass
          </button>
        </>
      )}

      <hr />

      <h3>Renew Pass</h3>
      <input placeholder="Pass ID or Vehicle Number" value={renewInput} onChange={(e) => setRenewInput(e.target.value)} />
      {!renewData && <button onClick={previewRenew} style={{ width: "100%" }}>Check Renewal</button>}

      {renewData && (
        <>
          <p><b>Owner:</b> {renewData.pass.owner_name}</p>
          <p><b>Expiry:</b> {new Date(renewData.pass.expiry_date).toLocaleDateString("en-IN")}</p>

          <input placeholder="Vehicle Number" value={renewVehicle} onChange={(e) => setRenewVehicle(e.target.value)} />
          <input placeholder="Phone" value={renewPhone} onChange={(e) => setRenewPhone(e.target.value)} />

          {!showRenewPayment && (
            <button style={{ width: "100%" }} onClick={() => setShowRenewPayment(true)}>
              Pay Now
            </button>
          )}

          {showRenewPayment && (
            <>
              <label><input type="radio" checked={renewPaymentMode === "cash"} onChange={() => setRenewPaymentMode("cash")} /> Cash</label>
              &nbsp;&nbsp;
              <label><input type="radio" checked={renewPaymentMode === "upi"} onChange={() => setRenewPaymentMode("upi")} /> UPI</label>
              {renewPaymentMode === "upi" && <img src={paytmQR} width="180" />}
              <button onClick={confirmRenew} style={{ width: "100%", marginTop: 10 }}>
                Confirm Renewal
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default MonthlyPassPage;
