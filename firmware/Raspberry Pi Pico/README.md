# Raspberry Pi Pico — RFID Firmware

## Overview

This directory contains the Raspberry Pi Pico firmware responsible for RFID card communication in the MEDIFLOW system.

The Pico is used as a dedicated RFID controller because the RC522 RFID module operates at 3.3V logic, making a separate controller useful alongside the 5V Arduino Mega.

## Hardware Components

- Raspberry Pi Pico
- RC522 RFID reader
- RFID card/tag
- Serial connection to Arduino Mega

## Responsibilities

- Communicate with the RC522 RFID reader using SPI.
- Detect and read RFID cards.
- Retrieve card identification information.
- Transmit the collected RFID data to the Arduino Mega through serial communication.

## Communication

The Pico communicates with the Arduino Mega using a serial connection at 9600 baud.

The Mega uses the received RFID information as part of the dispenser's control workflow.

## Firmware File

`mediflow_pico_rfid.ino` — Main RFID controller firmware.

## Notes

The Pico acts as a dedicated RFID subsystem. It does not independently control the complete medicine dispensing process.
