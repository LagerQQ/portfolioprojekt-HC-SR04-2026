#include <Arduino.h>

// Nano ESP32 pin labels work with both Arduino and GPIO pin numbering.
constexpr uint8_t TRIG_PIN = D2;
constexpr uint8_t ECHO_PIN = D3;
constexpr unsigned long ECHO_TIMEOUT_US = 30000UL;

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  digitalWrite(TRIG_PIN, LOW);
  pinMode(ECHO_PIN, INPUT);
}

void loop() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  const unsigned long echoDurationUs =
      pulseIn(ECHO_PIN, HIGH, ECHO_TIMEOUT_US);

  if (echoDurationUs == 0) {
    Serial.println("Ogiltig matning: inget fullstandigt eko inom 30 ms");
  } else {
    // Echo duration is the sound's round trip. Speed of sound: ~0.0343 cm/us.
    const float distanceCm = echoDurationUs * 0.0343f / 2.0f;
    Serial.print("Avstand: ");
    Serial.print(distanceCm, 1);
    Serial.println(" cm");
  }

  delay(500);
}
