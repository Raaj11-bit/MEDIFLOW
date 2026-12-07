# ESP8266 Firmware

This directory contains the firmware for the two ESP8266 D1 Mini boards used in MEDIFLOW.

## Files

- `mediflow_ap.ino` — Configures the host D1 Mini as a Wi-Fi access point.
- `mediflow_d1_gateway.ino` — Configures the gateway D1 Mini to connect to the network and communicate with the MEDIFLOW server and dispenser controller.

## Network Configuration

MEDIFLOW supports two network setups:

1. **Two-D1 Mini setup:** The host D1 Mini creates the Wi-Fi network, and the gateway D1 Mini connects to it using the configured network settings.
2. **Router setup:** A conventional Wi-Fi router replaces the host D1 Mini. The gateway D1 Mini and MEDIFLOW server connect to the router's network.

The gateway requires the correct network and server configuration to communicate successfully.

## Important

The two firmware files have different roles and are intended for separate ESP8266 boards. They are not interchangeable.
