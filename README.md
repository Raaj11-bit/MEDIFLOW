# MEDIFLOW
### Smart Medicine Dispensing and Inventory Management System

MEDIFLOW is a smart medicine dispensing system designed to address long waiting times and inefficiencies in medicine distribution at government hospitals.

It integrates automated medicine dispensing, PIN-based prescription verification, card-based collection, digital prescription records, and real-time inventory monitoring into a connected healthcare management system.

---

## Overview

In many government hospitals, patients experience delays while collecting prescribed medicines. At the same time, hospital staff must manage medicine distribution, maintain inventory records, and monitor stock availability.

MEDIFLOW explores how embedded systems, web technologies, and automation can work together to make this process more organized and efficient.

The project combines a physical medicine dispenser with a digital management platform to connect patients, doctors, and hospital staff.

## Key Features

- **Automated Medicine Dispensing:** A motor-controlled mechanism releases medicine packages.
- **PIN-Based Verification:** A generated PIN is used to verify medicine collection requests.
- **Card-Based Collection:** RFID-based card interaction is incorporated into the collection system.
- **Digital Prescription Records:** Prescription information is maintained digitally.
- **Inventory Management:** Medicine stock can be monitored through a management interface.
- **Low-Stock Monitoring:** The system is designed to support stock monitoring and replenishment management.
- **Connected Architecture:** The dispenser communicates with the digital platform through a wireless gateway.

## System Architecture

MEDIFLOW is organized into three major components:

### 1. Medicine Dispenser
The physical dispensing unit handles medicine collection and automated package release.

It includes:
- Raspberry Pi Pico controller
- ESP8266 D1 Mini wireless gateway
- Motor-control circuitry
- Medicine dispensing mechanism
- PIN and card-based verification interfaces

### 2. Web Dashboard and Backend
The software platform manages the digital operations of the system.

It includes:
- Backend server
- Doctor interface
- Staff management interface
- Patient-related functionality
- Prescription and inventory management
- Database operations

### 3. Communication Network
The communication layer connects the physical dispenser with the software platform.

It is responsible for exchanging relevant commands and data between the hardware and server.

## Technology Stack

| Category | Technologies |
|---|---|
| Microcontrollers | Raspberry Pi Pico, ESP8266 D1 Mini |
| Embedded Development | C++, Arduino IDE |
| Backend | Node.js, Express.js |
| Database | SQLite |
| Frontend | HTML, CSS, JavaScript |
| Hardware Control | Motor drivers and electronic control circuits |
| Communication | Wi-Fi |

## How It Works

The intended system workflow:

1. A doctor creates a digital prescription.
2. The system generates a collection PIN for the patient.
3. The patient approaches the medicine dispenser.
4. The system verifies the collection request.
5. The dispenser releases the corresponding medicine package.
6. The transaction is recorded digitally.
7. Inventory information is updated for monitoring and replenishment.

*The workflow describes the intended integrated system. Individual features may have different implementation and testing statuses in the current prototype.*

## Repository Structure

```text
MEDIFLOW/
│
├── server/       # Backend and server-side logic
├── dashboard/    # User interface documentation and files
├── firmware/     # Microcontroller firmware
├── hardware/     # Electronic and mechanical documentation
├── docs/         # Technical documentation
├── images/       # Project photographs and demonstrations
│
└── README.md     # Project overview
```

## Development Status

MEDIFLOW is an engineering prototype developed to demonstrate the integration of embedded hardware, web technologies, and automated medicine dispensing.

The physical dispensing mechanism has been tested, with a dispensing operation completed in under 30 seconds during prototype testing.

The project has also been demonstrated in a science exhibition.

Further development and testing are required before the system could be considered for real-world healthcare deployment.

## Limitations

The current prototype is not a certified medical device or a hospital-ready medicine distribution system.

Areas requiring further development include:
- Medicine safety and dispensing accuracy validation
- Secure patient data management
- Hardware reliability and long-term testing
- Integration with existing hospital infrastructure
- Real-world operational testing

## Future Scope

Potential areas of further development include:

- Improved medicine storage and dispensing mechanisms
- Advanced inventory forecasting
- Automated stock replenishment notifications
- Stronger authentication and data security
- Hospital-wide deployment architecture
- Integration with digital healthcare infrastructure

## Project Documentation

Technical documentation, hardware details, firmware information, and development resources are organized in their respective directories.

## Disclaimer

MEDIFLOW is an educational engineering prototype developed for demonstration and research purposes. It is not intended for actual medical use or unsupervised medicine distribution.

---

**MEDIFLOW — Connecting Healthcare Automation, Embedded Systems, and Digital Infrastructure.**
