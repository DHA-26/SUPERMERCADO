#include <SPI.h>
#include <MFRC522.h>

#define RST_PIN 9
#define SS_PIN 10

MFRC522 lector(SS_PIN, RST_PIN);

void setup() {
  Serial.begin(9600);
  pinMode(SS_PIN, OUTPUT);
  digitalWrite(SS_PIN, HIGH);
  SPI.begin();
  lector.PCD_Init();
  delay(50);
  lector.PCD_SetAntennaGain(MFRC522::RxGain_max);
  lector.PCD_AntennaOn();

  byte version = lector.PCD_ReadRegister(MFRC522::VersionReg);
  Serial.println("NFC Reader initialized.");
  if (version == 0x00 || version == 0xFF) {
    Serial.println("ERROR: RC522 not detected. Check wiring and 3.3V power.");
  } else {
    Serial.print("RC522 detected. Version: 0x");
    Serial.println(version, HEX);
    Serial.println("Ready to scan cards...");
  }
}

void loop() {
  // Verificar si hay una nueva tarjeta presente
  if (!lector.PICC_IsNewCardPresent()) {
    return;
  }

  // Verificar si se pudo leer el serial de la tarjeta
  if (!lector.PICC_ReadCardSerial()) {
    return;
  }

  // Enviar UID en formato consistente con espacios
  Serial.print("UID: ");

  for (byte i = 0; i < lector.uid.size; i++) {
    // Agregar un cero adelante si el byte es menor a 0x10
    if (lector.uid.uidByte[i] < 0x10) {
      Serial.print("0");
    }

    // Imprimir el byte en hexadecimal en mayúsculas
    Serial.print(lector.uid.uidByte[i], HEX);
    
    // Agregar espacio entre bytes (excepto el último)
    if (i < lector.uid.size - 1) {
      Serial.print(" ");
    }
  }

  Serial.println(); // Nueva línea para indicar fin del UID

  // Detener comunicación con la tarjeta
  lector.PICC_HaltA();
  lector.PCD_StopCrypto1();

  // Esperar a que se retire la tarjeta para permitir el siguiente escaneo.
  while (lector.PICC_IsNewCardPresent()) {
    delay(50);
  }
}