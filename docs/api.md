# FlowFarmaa API Reference & Examples

> Interactive OpenAPI / Swagger UI is served automatically by NestJS at:
> `http://localhost:3000/api/docs` (OpenAPI JSON at `http://localhost:3000/api/docs-json`).

## Authentication & Error Format

- Protected endpoints expect `Authorization: Bearer <accessToken>`.
- IoT temperature ingestion (`POST /cold-chain/readings`) is `@Public()` and authenticates with the per-refrigerator `x-sensor-key` header.
- All errors use a uniform JSON envelope:

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Insufficient stock for Insulin Glargina-F (requested 10, available 4)"
  }
}
```

## Example Requests

### 1. Authenticate (`POST /auth/login`)

```bash
curl -s -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"pharmacist1.depota@flowfarmaa.test","password":"DemoPass123!"}'
```

### 2. Submit E-Prescription as Doctor (`POST /prescriptions`)

```bash
curl -s -X POST http://localhost:3000/prescriptions \
  -H "Authorization: Bearer $DOCTOR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "pharmacyId": "00000000-0000-4000-0001-000000000001",
    "patientId": "00000000-0000-4000-0003-000000000002",
    "isCompounded": false,
    "items": [
      {
        "drugId": "00000000-0000-4000-0004-000000000013",
        "dose": "500 mg",
        "frequency": "2x daily",
        "quantity": 10,
        "instructions": "Take with meals"
      }
    ]
  }'
```

### 3. Preview Clinical Safety & Verify with FEFO Reservation (`POST /prescriptions/:id/verify`)

```bash
curl -s http://localhost:3000/prescriptions/$RX_ID/safety-check \
  -H "Authorization: Bearer $PHARMACIST_TOKEN"

curl -s -X POST http://localhost:3000/prescriptions/$RX_ID/verify \
  -H "Authorization: Bearer $PHARMACIST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"overrideReason":"Confirmed tolerance with prescribing physician"}'
```

### 4. Book a Patient Pickup Slot (`POST /pickup/bookings`)

```bash
curl -s -X POST http://localhost:3000/pickup/bookings \
  -H "Authorization: Bearer $PATIENT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"prescriptionId":"'$RX_ID'","slotId":"'$SLOT_ID'"}'
```

### 5. Stream Cold-Chain Sensor Readings (`POST /cold-chain/readings`)

```bash
curl -s -X POST http://localhost:3000/cold-chain/readings \
  -H "x-sensor-key: ff_sensor_depota_01_demo" \
  -H "Content-Type: application/json" \
  -d '{
    "readings": [
      {"temperatureCelsius": 9.4, "recordedAt": "2026-12-07T02:00:00.000Z"},
      {"temperatureCelsius": 11.2, "recordedAt": "2026-12-07T02:35:00.000Z"}
    ]
  }'
```

### 6. Resolve Quarantined Batch (`POST /cold-chain/excursions/:id/batches/:batchId/resolve`)

```bash
curl -s -X POST http://localhost:3000/cold-chain/excursions/$EXCURSION_ID/batches/$BATCH_ID/resolve \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"DISCARD","reason":"Exceeded 8C beyond stability window"}'
```

### 7. Admin Analytics Dashboard (`GET /analytics/dashboard`)

```bash
curl -s "http://localhost:3000/analytics/dashboard?days=14" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```
