# MEDIFLOW Firmware

## Overview

This directory contains the embedded firmware developed for the MEDIFLOW automated medicine dispensing system.

The firmware is distributed across multiple microcontrollers, with each controller responsible for specific hardware and communication tasks.

## Controller Architecture

MEDIFLOW uses three controller units:

| Controller | Role |
|---|---|
| Arduino Mega | Main dispenser controller |
| Raspberry Pi Pico | Dedicated RFID controller |
| ESP8266 D1 Mini | Wi-Fi access point and network gateway |

## Directory Structure

```text
firmware/
├── mega/
│   ├── README.md
│   └── mediflow_mega.ino
│
├── pico/
│   ├── README.md
│   └── mediflow_pico_rfid.ino
│
└── esp8266/
    ├── README.md
    ├── mediflow_ap.ino
    └── mediflow_d1_gateway.ino
```

## Communication Architecture

- The Raspberry Pi Pico communicates with the Arduino Mega through serial communication.
- The ESP8266 gateway provides network communication between the dispenser controller and the MEDIFLOW backend.
- A separate ESP8266 can operate as the host access point.
- A conventional Wi-Fi router can replace the host access point.

## Individual Firmware Documentation

- **[Arduino Mega](mega/README.md)** — Main dispenser control and hardware coordination.
- **[Raspberry Pi Pico](pico/README.md)** — RFID reader communication and card identification.
- **[ESP8266](esp8266/README.md)** — Wi-Fi access point and gateway functionality.

## Development Notes

Each controller has a separate firmware implementation and a defined responsibility within the overall system.

Refer to the individual controller directories for hardware requirements, communication details and firmware-specific documentation.
