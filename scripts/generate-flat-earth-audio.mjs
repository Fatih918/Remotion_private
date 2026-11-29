import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { EdgeTTS } from "node-edge-tts";

const outputDir = resolve("public/audio/flat-earth");
await mkdir(outputDir, { recursive: true });

const sampleRate = 24000;
const writeWav = async (name, seconds, sampleAt) => {
  const count = Math.floor(sampleRate * seconds);
  const data = Buffer.alloc(count * 2);
  for (let i = 0; i < count; i++) {
    const value = Math.max(-1, Math.min(1, sampleAt(i / sampleRate, i / count)));
    data.writeInt16LE(Math.round(value * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8); header.write("fmt ", 12); header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write("data", 36); header.writeUInt32LE(data.length, 40);
  await writeFile(resolve(outputDir, name), Buffer.concat([header, data]));
};

await writeWav("ambient.wav", 60, (t) => {
  const fade = Math.min(1, t / 2, (60 - t) / 3);
  const swell = 0.65 + 0.35 * Math.sin(t * Math.PI / 8);
  return fade * swell * (0.10 * Math.sin(2 * Math.PI * 55 * t) +
    0.055 * Math.sin(2 * Math.PI * 82.41 * t) +
    0.035 * Math.sin(2 * Math.PI * 110 * t) +
    0.018 * Math.sin(2 * Math.PI * (220 + Math.sin(t / 5) * 4) * t));
});
await writeWav("hit.wav", 0.55, (t) => {
  const env = Math.exp(-t * 8);
  const freq = 78 - 42 * (t / 0.55);
  return env * (0.55 * Math.sin(2 * Math.PI * freq * t) +
    0.12 * Math.sin(2 * Math.PI * 38 * t));
});
let seed = 731;
const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 1073741823 - 1; };
await writeWav("whoosh.wav", 0.7, (t) => {
  const env = Math.sin(Math.PI * t / 0.7) ** 2;
  return env * (0.11 * random() + 0.035 * Math.sin(2 * Math.PI * (180 - t * 100) * t));
});

const narration = `Bayangkan jika Bumi sebenarnya datar. Bukan bola, melainkan cakram raksasa. Apa yang berubah? Pertama, gravitasi. Pada cakram, arah tarikan gravitasi akan berbeda menurut posisi. Dekat tepi, tarikan cenderung mengarah ke pusat. Permukaan laut dan atmosfer tidak akan berperilaku seperti yang kita amati. Kedua, langit. Matahari dan bintang harus menjelaskan pola siang dan malam, musim, serta zona waktu di seluruh dunia. Ketiga, satelit dan GPS. Navigasi modern memakai satelit yang mengorbit, pengukuran waktu presisi, dan model gravitasi. Keempat, rute penerbangan dan pelayaran harus cocok dengan jarak serta arah pada peta yang sama. Lalu, bukti apa yang kita punya? Bayangan Bumi saat gerhana Bulan, kapal yang menghilang dari bagian bawah lebih dulu, dan langit yang berubah menurut lintang. Semua pengamatan ini konsisten dengan Bumi yang hampir bulat, sedikit pepat di kutub. Jadi, jika Bumi datar, kita harus menulis ulang fisika dan teknologi. Namun bukti yang terukur justru menunjukkan Bumi bukan datar.`;
const tts = new EdgeTTS({
  voice: "id-ID-ArdiNeural",
  lang: "id-ID",
  outputFormat: "audio-24khz-96kbitrate-mono-mp3",
  timeout: 120000,
});
await tts.ttsPromise(narration, resolve(outputDir, "voiceover.mp3"));
console.log("Generated flat-earth voice-over, ambient bed, hit, and whoosh assets.");
