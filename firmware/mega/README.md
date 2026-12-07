# Arduino Mega — Main Dispenser Controller

## Overview

This directory contains the Arduino Mega firmware responsible for the primary hardware control operations of the MEDIFLOW medicine dispensing unit.

The Mega acts as the main embedded controller, coordinating user input, display operations, dispensing mechanisms and communication with other system components.

## Hardware Components

- Arduino Mega
- Keypad
- LCD display
- Motor/actuator control circuit
- Raspberry Pi Pico RFID subsystem
- ESP8266 D1 Mini gateway

## Responsibilities

- Handle keypad input from the user.
- Display system messages and operational status on the LCD.
- Control the medicine dispensing mechanism.
- Communicate with the Raspberry Pi Pico to receive RFID information.
- Coordinate hardware operations with the MEDIFLOW communication system.

## Communication

The Arduino Mega is part of the MEDIFLOW controller network.

- **Raspberry Pi Pico:** Receives RFID information through serial communication.
- **ESP8266 D1 Mini:** Provides the network communication pathway between the dispenser and the backend server.

## Firmware File 

`mediflow_mega.ino` — Main Arduino Mega controller firmware.

## Notes

The Arduino Mega coordinates the physical dispenser operations. The backend server handles the digital prescription and related application logic.
