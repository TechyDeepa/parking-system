import axios from "axios";

const API = "http://192.168.29.97:5000";

export const createEntry = (
  vehicle_type,
  vehicle_number,
  entry_paid_amount,
  entry_payment_mode
) => {
  return axios.post(`${API}/entry`, {
    vehicle_type,
    vehicle_number,
    entry_paid_amount,
    entry_payment_mode,
  });
};
