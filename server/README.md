# MEDIFLOW Server

The server-side application of **MEDIFLOW**, an automated medicine dispensing and inventory management system designed to improve medicine distribution and reduce waiting time in healthcare facilities.

The server connects the doctor and staff interfaces with the dispenser hardware. It manages user authentication, patient records, prescriptions, dispensing requests, machine status and medicine inventory.

---

## 1. Overview

The MEDIFLOW server is built using Node.js and Express.js. It provides API endpoints for the web interfaces and dispenser hardware while maintaining application data in a local SQLite database.

The server also hosts the frontend files used by doctors, staff and patients.

### Main Responsibilities

- Doctor and staff authentication
- Patient registration and login
- Digital prescription creation and management
- Prescription PIN verification
- Dispenser communication and status monitoring
- Medicine inventory management
- RFID patient-card association
- Dispensing transaction records
- Prescription viewing and downloading

---

## 2. Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | Server-side JavaScript runtime |
| Express.js | HTTP server and API routing |
| SQLite | Local database |
| bcryptjs | Password hashing |
| express-session | Session-based authentication |
| HTML | Frontend page structure |
| CSS | Interface styling |
| JavaScript | Frontend functionality and API communication |

**Node.js requirement:** Version 22.13 or later.

The application uses Node.js's built-in SQLite functionality.

---

## 3. Directory Structure

```text
server/
│
├── server.js
├── config.js
├── db.js
├── middleware.js
│
├── routes/
│   ├── auth.js
│   ├── dispenser.js
│   ├── patients.js
│   ├── prescribe.js
│   └── staff.js
│
├── public/
│   ├── css/
│   │   ├── style.css
│   │   └── style.light.css
│   │
│   ├── js/
│   │   ├── doctor.js
│   │   ├── staff.js
│   │   ├── patient.js
│   │   ├── login.js
│   │   └── register.js
│   │
│   ├── login.html
│   ├── patient.html
│   └── register.html
│
├── views/
│   ├── doctor.html
│   └── staff.html
│
├── package.json
└── package-lock.json
```

---

## 4. Main Components

### 4.1 Server — `server.js`

The main entry point of the application.

Responsibilities:

- Initializes the Express application.
- Configures session handling.
- Registers API routes.
- Serves frontend files.
- Protects doctor and staff dashboard pages.
- Listens for connections across the local network.

The server listens on all network interfaces using the configured port.

### 4.2 Database — `db.js`

Handles SQLite database initialization and data operations.

The database contains the following main tables:

| Table | Purpose |
|---|---|
| `users` | Doctor and staff accounts |
| `prescriptions` | Prescription records |
| `machines` | Dispenser machine information |
| `inventory` | Medicine stock information |
| `patient_cards` | Patient and RFID card associations |
| `dispense_log` | Dispensing transaction records |

The database is initialized locally by the application.

### 4.3 API Routes — `routes/`

| File | Responsibility |
|---|---|
| `auth.js` | Doctor and staff authentication |
| `patients.js` | Patient registration, login and prescription access |
| `prescribe.js` | Doctor prescription operations |
| `staff.js` | Staff operations, inventory and card management |
| `dispenser.js` | Dispenser communication and verification |

### 4.4 Middleware — `middleware.js`

Provides access control and device authentication.

- `requireRole()` checks whether a user has the required role.
- `requireDevice()` verifies the dispenser's device key.

Unauthorized requests are rejected.

### 4.5 Frontend — `public/` and `views/`

The frontend is distributed across two directories.

**Public directory**

Contains the login, registration and patient pages, shared CSS stylesheets and JavaScript files.

**Views directory**

Contains the protected doctor and staff dashboard pages.

The original directory relationships are preserved because the Express server serves these files from their existing locations.

---

## 5. Network Configuration

MEDIFLOW uses a configured local Wi-Fi network for communication between the server and dispenser hardware.

### Wi-Fi Settings

| Parameter | Default Value |
|---|---|
| Wi-Fi SSID | `mediflow` |
| Wi-Fi Password | `12345678` |
| Server Port | `3000` |

**Important:** The server does not create the Wi-Fi network itself. The network must be configured separately through a router or mobile hotspot.

The server, ESP8266 D1 Mini and other connected devices must use the appropriate network configuration.

The server's local IP address is displayed in the terminal when it starts.

### Device Authentication

The dispenser communicates with the server using a device authentication key.

| Parameter | Value |
|---|---|
| Request header | `x-device-key` |
| Default development key | `mediflow-device-key` |

The device key configured on the server must match the key sent by the D1 Mini.

---

## 6. System Configuration

Application settings are maintained in `config.js`.

| Setting | Default | Description |
|---|---:|---|
| `PORT` | 3000 | Server listening port |
| `WIFI_SSID` | `mediflow` | Wi-Fi network name |
| `WIFI_PASSWORD` | `12345678` | Wi-Fi network password |
| `DEVICE_KEY` | Development default | Dispenser authentication key |
| `SESSION_SECRET` | Development placeholder | Session protection secret |
| `CODE_VALID_HOURS` | 24 | Prescription code validity |
| `MAX_WRONG_PINS` | 3 | Incorrect PIN attempts allowed |
| `LOCKOUT_MINUTES` | 5 | Machine lockout duration |
| `ONLINE_SECONDS` | 20 | Machine online-status interval |
| `DOCTOR_ONLINE_SECONDS` | 60 | Doctor online-status interval |

### Security Notes

- Default device keys and session secrets are for development only.
- Sensitive configuration values should be moved to environment variables before public deployment.
- Wi-Fi credentials should not be reused for personal networks.
- Default demonstration passwords must be changed before deployment.
- Do not upload actual database files, environment files or private credentials.

---

## 7. Demonstration Login Accounts

The database initialization code creates the following default accounts when the users table is empty.

### Doctor Account

| Field | Value |
|---|---|
| Username / ID | `doctor1` |
| Password | `doctor123` |
| Role | Doctor |

### Staff Account

| Field | Value |
|---|---|
| Username / ID | `staff1` |
| Password | `staff123` |
| Role | Staff |

**Note:** These are default development and demonstration credentials, not production accounts. They should be changed before sharing a publicly accessible deployment. If an existing database already contains users, these accounts may not be created again.

---

## 8. API Overview

The server exposes the following main API groups.

| API Group | Main Operations |
|---|---|
| `/api/auth` | Login, logout and session information |
| `/api/patient` | Patient registration, login and prescription access |
| `/api` | Doctor prescription operations |
| `/api/staff` | Staff operations, inventory and RFID card management |
| `/api/dispenser` | Device heartbeat, PIN verification and dispensing confirmation |

### Important Dispenser Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/dispenser/heartbeat` | Machine status communication |
| POST | `/api/dispenser/verify` | Prescription-code verification |
| POST | `/api/dispenser/confirm` | Dispensing confirmation |

Dispenser endpoints require device-key authentication.

---

## 9. Running the Server

### Requirements

- Node.js 22.13 or later
- npm
- A configured local Wi-Fi network

### Installation

Open a terminal inside the server directory and run:

```bash
npm install
```

### Start the Application

```bash
npm start
```

By default, the server listens on port `3000`.

After startup, the terminal displays the local network address that can be used to access the application from connected devices.

---

## 10. Hardware Communication

The server is part of a larger hardware-software system.

The general communication arrangement is:

1. The doctor creates a digital prescription through the doctor dashboard.
2. The server stores the prescription and generates a prescription code.
3. The patient uses the code at the dispenser.
4. The dispenser communicates with the server for verification.
5. The dispensing operation is confirmed and recorded.
6. Inventory and machine information are maintained by the server.

The ESP8266 D1 Mini provides the wireless network interface for dispenser communication.

The Arduino Mega handles the primary dispenser control, while the Raspberry Pi Pico handles the RC522 RFID subsystem and communicates with the Mega.

---

## 11. Development Status

MEDIFLOW is an educational engineering prototype developed through the integration of software, electronics and mechanical systems.

The server application includes backend routes, database initialization, web interfaces, authentication and dispenser communication endpoints.

Hardware integration and individual features should be considered under development until verified through testing.

This project is not a certified medical device or a production-ready hospital deployment system.

---

## 12. Current Limitations

- The application currently uses local SQLite storage.
- The system is designed around a configured local network.
- Hardware-server communication depends on correct network and device configuration.
- The database and application require further testing before deployment.
- The system has not undergone clinical validation or medical-device certification.
- Additional security, backup and reliability measures are required for real-world use.

---

## 13. Future Scope

- Improved database and backup management.
- Stronger authentication and configuration management.
- Expanded medicine inventory and reporting.
- Improved hardware communication reliability.
- Better machine monitoring and fault detection.
- Additional testing of the complete dispensing workflow.
- Further development of the patient and staff interfaces.

---

## Project Information

**Project:** MEDIFLOW  
**Module:** Server and Backend  
**Category:** Healthcare Technology / Embedded Systems / Software Engineering  
**Status:** Educational Prototype

