# 🎧 DDJ PRO STUDIO - Bàn DJ Chuyên Nghiệp Trên Web

<div align="center">

![Version](https://img.shields.io/badge/phiên_bản-2.0-violet?style=for-the-badge)
![React](https://img.shields.io/badge/React-19.3-61DAFB?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=for-the-badge&logo=typescript)

**Bàn DJ 2-deck chuyên nghiệp hoàn chỉnh chạy 100% trên trình duyệt web với Web Audio API**

</div>

---

## 📋 Tổng Quan

**DDJ Pro Studio** là một ứng dụng DJ chuyên nghiệp được xây dựng hoàn toàn bằng công nghệ web hiện đại. Ứng dụng mô phỏng đầy đủ các tính năng của bàn DJ chuyên nghiệp như Pioneer CDJ-3000 và DJM-900NXS2, bao gồm:

- 🎚️ **2 Deck** với điều khiển tempo/pitch độc lập
- 🎛️ **Mixer 4-channel** với EQ 3-band Kill & Color FX Filter
- 🎸 **6 loại hiệu ứng DSP** thời gian thực (Echo, Reverb, Flanger, Bitcrusher, Slicer, Filter)
- 🥁 **Sampler 8-pad** với âm thanh được tổng hợp sẵn
- 🧠 **AI Stem Separation** (tách riêng Vocals / Drums / Bass / Other)
- 🔄 **Auto-DJ** tự động mix nhạc liên tục
- 📊 **Waveform 2-track** hiển thị song song với đồng bộ beat
- 🎙️ **Ghi âm Master Mix** xuất file WAV lossless
- ⌨️ **Phím tắt toàn diện** cho workflow chuyên nghiệp

---

## ✨ Tính Năng Chính

### 🎛️ Điều Khiển Deck

#### Phát & Điều Khiển Phát
- **Play/Pause**: Chơi/tạm dừng track
- **CUE Button**: Đặt điểm cue, preview khi giữ
- **SYNC**: Tự động đồng bộ BPM và phase beat giữa 2 deck
- **Tempo Slider**: Điều chỉnh pitch ±8%, ±16%, hoặc ±50%
- **Pitch Bend**: Nudge tạm thời để căn beat
- **Jog Wheel**: Scratch vinyl, nudge, seek track
- **Vinyl Mode**: Bật/tắt chế độ vinyl platter

#### Hot Cues & Loops
- **8 Hot Cue Points**: Đặt và nhảy tức thì đến các điểm đánh dấu
- **Auto Loop**: 1/2, 1, 2, 4, 8, 16, 32 beat loops
- **Loop In/Out**: Tạo loop tùy chỉnh
- **Loop Scale**: Nhân đôi hoặc giảm nửa độ dài loop
- **Loop Exit**: Thoát loop nhưng giữ điểm start/end

#### Performance Pads (4 chế độ)
1. **HOT CUE**: Trigger 8 cue points
2. **AUTO LOOP**: Loops beat-synced (1/4, 1/2, 1, 2, 4, 8, 16, 32)
3. **BEAT JUMP**: Nhảy về trước/sau theo beat
4. **PAD FX**: Hiệu ứng tạm thời (Echo, Reverse, Stutter, Roll)

#### Tính Năng Nâng Cao
- **Quantize**: Tự động snap cues/loops vào beat grid
- **Slip Mode**: Tiếp tục phát ẩn trong lúc scratch/loop
- **Key Lock**: Giữ nguyên key khi thay đổi tempo
- **BPM Detection**: Tự động phát hiện BPM khi load track

### 🎚️ Mixer Chuyên Nghiệp

#### EQ & Filter (Mỗi Channel)
- **3-Band EQ**: Low (250 Hz), Mid (1 kHz), High (3.8 kHz)
- **EQ Kill Buttons**: Tắt hoàn toàn từng dải tần
- **Color FX Filter**: Lowpass/Highpass với resonance
- **Trim Gain**: 0-200% (+∞ dB)
- **Channel Fader**: 0-100% với đường cong mượt

#### Master Section
- **Crossfader**: -100% (Deck A) đến +100% (Deck B)
- **Crossfader Curves**: Smooth, Linear, Cut
- **Master Volume**: Điều khiển âm lượng tổng
- **Master Limiter**: DynamicsCompressor tự động chống clipping
- **VU Meters**: Hiển thị mức âm lượng realtime cho mỗi channel và master

#### Cue/Monitor
- **Headphone Cue (PFL)**: Nghe trước từng channel
- **Cue Mix**: Trộn giữa Cue và Master trong tai nghe
- **Cue Volume**: Điều chỉnh âm lượng tai nghe

### 🎸 FX Rack (6 Hiệu Ứng DSP)

Mỗi unit FX có thể route vào Deck A, Deck B, hoặc Master:

1. **ECHO** - Delay đồng bộ tempo với feedback và damping filter
2. **REVERB** - Convolution reverb với decay điều chỉnh được
3. **FLANGER** - Phaser/Flanger với LFO tốc độ biến đổi
4. **BITCRUSHER** - Bit-depth reduction (2-7 bit)
5. **SLICER** - Rhythmic gate đồng bộ beat
6. **FILTER** - Resonant bandpass 160 Hz - 12 kHz

Mỗi FX có:
- **ON/OFF**: Bật/tắt
- **MIX**: Dry/Wet 0-100%
- **PARAM**: Điều chỉnh độ sâu/tốc độ hiệu ứng
- **BEAT DIV**: Đồng bộ tempo (1/4, 1/2, 3/4, 1, 2 beat)

### 🥁 Sampler 8-Pad

#### Sample Mặc Định (Được Tổng Hợp)
1. **AIRHORN** - Classic reggae/club airhorn
2. **SIREN** - Dub siren sweep
3. **LASER** - Laser zap sound
4. **SCRATCH** - Vinyl scratch chirp
5. **808 SUB** - Sub bass drop
6. **CLAP** - Club clap
7. **ROLL** - Snare roll
8. **RISER** - White noise riser

#### Tính Năng
- **Trigger Mode**: One-shot hoặc loop
- **Volume Control**: Âm lượng riêng cho mỗi pad
- **Custom Samples**: Upload file âm thanh riêng (MP3, WAV, OGG, M4A)
- **Master Volume**: Điều chỉnh tổng âm lượng sampler
- **Phím tắt F1-F8**: Trigger nhanh các pad

### 🧠 AI Stem Separation

Tách track thành 4 stem độc lập để remix sáng tạo:

#### 2 Engine Hỗ Trợ

**1. SPECTRAL HPSS (Mặc định - Chạy trong trình duyệt)**
- Thuật toán HPSS (Harmonic-Percussive Source Separation)
- Xử lý 100% offline trong browser
- Không cần server, không cần GPU
- Tốc độ: ~15-30s cho track 3-4 phút
- Chất lượng: Tốt cho việc loại bỏ vocals hoặc tách drums

**2. DEMUCS AI (Yêu cầu Python server)**
- Sử dụng Meta Demucs v4 (htdemucs model)
- Chất lượng stem cực kỳ cao (state-of-the-art 2024)
- Yêu cầu chạy `server/demucs_server.py`
- Hỗ trợ GPU (CUDA) để tăng tốc xử lý
- Tốc độ: ~20-60s (CPU) hoặc ~5-15s (GPU)

#### Điều Khiển Stems
- **Volume**: 0-120% cho mỗi stem
- **Mute/Solo**: Tắt hoặc nghe riêng từng stem
- **Presets**: Full Mix, Acapella, Instrumental, Drums+Bass
- **Realtime Control**: Thay đổi không gián đoạn trong lúc phát

#### Cách Setup Demucs Server

```bash
# Cài đặt dependencies
cd server
pip install -r requirements.txt

# Chạy server (CPU)
python demucs_server.py

# Server sẽ chạy tại http://localhost:8000
# Mở Stems Modal trong app và chọn "DEMUCS AI" engine
```

**Lưu ý**:
- Demucs model (~250 MB) sẽ được tải tự động lần đầu chạy
- GPU (CUDA) sẽ được sử dụng tự động nếu có
- CPU mode vẫn hoạt động tốt nhưng chậm hơn 3-5 lần

### 🔄 Auto-DJ

Chế độ tự động mix liên tục:

- Tự động load track tiếp theo từ Automix Queue
- Tự động transition với crossfader smooth khi track sắp hết
- Phát hiện khi deck đang active còn 6s cuối
- Load deck idle với track tiếp theo
- Thực hiện auto transition 8 giây mượt mà
- Tiếp tục vòng lặp cho đến khi hết queue

**Cách sử dụng**:
1. Thêm tracks vào Automix Queue bằng nút "ADD TO QUEUE"
2. Load 2 deck với 2 track đầu tiên
3. Bật nút **AUTO-DJ** trên TopBar
4. Nhấn Play trên 1 trong 2 deck
5. App sẽ tự động mix các track tiếp theo

### 📊 Waveform Display

Hiển thị waveform song song 2 deck với:
- **Dual Waveform**: Waveform đầy đủ cho cả 2 deck
- **Peak Waveform**: Hiển thị amplitude peaks
- **Low/High Separation**: Phân tích tần số thấp (kick/bass) và cao (hi-hat/cymbals)
- **Playhead**: Vị trí phát hiện tại
- **Hot Cues**: Markers hiển thị trên waveform
- **Loop Region**: Vùng loop được highlight
- **BPM Grid**: Grid đồng bộ beat (nếu quantize bật)
- **Click to Seek**: Click vào waveform để jump đến vị trí

### 🎙️ Master Mix Recording

Ghi lại toàn bộ mix của bạn:

- **Format**: WAV (16-bit PCM, Stereo)
- **Sample Rate**: 44.1 kHz hoặc 48 kHz (theo audio context)
- **Latency**: Zero-latency recording (ScriptProcessorNode tap)
- **Quality**: Lossless, không nén
- **Timer**: Hiển thị thời gian ghi realtime (MM:SS)
- **Download**: Tự động tạo link download khi dừng ghi

**Cách sử dụng**:
1. Nhấn nút **REC MIX** để bắt đầu ghi
2. Mix như bình thường
3. Nhấn lại để dừng ghi
4. Nhấn nút **SAVE WAV** để tải file về

---

## 🛠️ Công Nghệ Sử Dụng

### Frontend
- **React 19.3** - UI framework
- **TypeScript 7.0** - Type-safe development
- **Vite 8.4** - Build tool & dev server
- **Tailwind CSS 4.3** - Utility-first CSS framework
- **Lucide React** - Icon library
- **Web Audio API** - Audio engine & DSP

### Audio Processing
- **AudioContext**: Core audio engine
- **AudioBufferSourceNode**: Track playback với pitch/tempo control
- **BiquadFilterNode**: EQ & filter processing
- **DynamicsCompressorNode**: Master limiter
- **ConvolverNode**: Reverb engine
- **GainNode**: Volume/mix control
- **AnalyserNode**: Waveform & spectrum visualization
- **ScriptProcessorNode**: Recording & custom DSP

### Thuật Toán
- **BPM Detection**: Autocorrelation trong frequency domain
- **Beat Grid Quantization**: Snap to beat subdivisions
- **Phase Alignment**: Beat-synced deck synchronization
- **HPSS Stem Separation**: Harmonic-Percussive Source Separation
- **STFT**: Short-Time Fourier Transform cho spectral processing
- **Wiener Filtering**: Stem masking algorithm

### Backend (Optional - Cho Demucs AI)
- **FastAPI** - Python web framework
- **PyTorch** - Deep learning framework
- **Demucs v4** - Meta AI stem separation model
- **SoundFile** - Audio I/O
- **CORS**: Cross-origin support

---

## 🚀 Cài Đặt & Chạy Dự Án

### Yêu Cầu Hệ Thống
- **Node.js**: >= 18.0.0
- **npm** hoặc **pnpm** hoặc **yarn**
- **Trình duyệt**: Chrome/Edge/Brave >= 90, Firefox >= 90, Safari >= 15

### Cài Đặt Frontend

```bash
# Clone repository
git clone <repository-url>
cd ddj

# Cài đặt dependencies
npm install
# hoặc
pnpm install

# Chạy development server
npm run dev

# Build cho production
npm run build

# Preview production build
npm run preview

# Chạy linter
npm run lint
```

Mở trình duyệt tại: **http://localhost:5173**

### Cài Đặt Demucs Server (Tùy Chọn)

Nếu muốn sử dụng AI stem separation chất lượng cao:

```bash
# Di chuyển vào thư mục server
cd server

# Tạo virtual environment (khuyến nghị)
python -m venv venv
source venv/bin/activate  # Linux/Mac
# hoặc
venv\Scripts\activate  # Windows

# Cài đặt dependencies
pip install -r requirements.txt

# Chạy server
python demucs_server.py

# Server sẽ lắng nghe tại http://localhost:8000
```

---

## ⌨️ Phím Tắt

### Deck A
| Phím | Chức năng |
|------|-----------|
| `Q` | Play/Pause |
| `W` | CUE (giữ để preview) |
| `E` | SYNC |
| `A` | Beat Jump -4 beats |
| `S` | Beat Jump +4 beats |
| `1-4` | Hot Cues 1-4 |

### Deck B
| Phím | Chức năng |
|------|-----------|
| `P` | Play/Pause |
| `O` | CUE (giữ để preview) |
| `I` | SYNC |
| `K` | Beat Jump -4 beats |
| `L` | Beat Jump +4 beats |
| `5-8` | Hot Cues 5-8 |

### Mixer & Global
| Phím | Chức năng |
|------|-----------|
| `←` | Crossfader sang trái |
| `→` | Crossfader sang phải |
| `C` | Crossfader về center |
| `Space` | Auto Transition |

### Sampler
| Phím | Chức năng |
|------|-----------|
| `F1-F8` | Trigger Sampler Pads 1-8 |

---

## 📁 Cấu Trúc Thư Mục

```
ddj/
├── public/              # Static assets
│   ├── favicon.svg
│   ├── icons.svg
│   └── ping.json
├── server/              # Python Demucs AI backend
│   ├── demucs_server.py
│   └── requirements.txt
├── src/
│   ├── audio/          # Audio engine & DSP
│   │   ├── bpmDetector.ts       # BPM detection algorithm
│   │   ├── demoTracks.ts        # Built-in synthesized tracks
│   │   ├── djAudioEngine.ts     # Main audio engine class
│   │   ├── fxEngine.ts          # FX processor (6 effects)
│   │   ├── samplerEngine.ts     # 8-pad sampler
│   │   └── stemSeparator.ts     # Stem separation (HPSS + Demucs)
│   ├── components/     # React UI components
│   │   ├── DeckPanel.tsx        # Deck control panel
│   │   ├── DualWaveform.tsx     # Parallel waveform display
│   │   ├── FxRack.tsx           # FX unit controls
│   │   ├── JogWheel.tsx         # Virtual jog wheel
│   │   ├── LibraryPanel.tsx     # Track library & queue
│   │   ├── MixerPanel.tsx       # Mixer controls
│   │   ├── RotaryKnob.tsx       # Rotary knob component
│   │   ├── SamplerPanel.tsx     # Sampler pad grid
│   │   ├── ShortcutsModal.tsx   # Keyboard shortcuts help
│   │   ├── SliderControl.tsx    # Slider component
│   │   ├── StemsModal.tsx       # Stem separation UI
│   │   ├── TopBar.tsx           # Top bar with controls
│   │   └── VuMeter.tsx          # VU meter display
│   ├── types/
│   │   └── dj.ts               # TypeScript type definitions
│   ├── App.tsx         # Main app component
│   ├── App.css         # App styles
│   ├── index.css       # Global styles
│   └── main.tsx        # Entry point
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

---

## 🎯 Workflow Sử Dụng

### Workflow Cơ Bản

1. **Load Tracks**
   - Kéo thả file MP3/WAV vào deck
   - Hoặc upload qua Library Panel
   - Hoặc sử dụng demo tracks có sẵn

2. **Chuẩn Bị Mix**
   - Load track vào Deck A và Deck B
   - Điều chỉnh pitch để match BPM (hoặc dùng SYNC)
   - Set cue points và hot cues
   - Preview trong headphone (CUE button)

3. **Mix**
   - Play Deck A
   - Dùng crossfader để transition sang Deck B
   - Điều chỉnh EQ, filter, FX
   - Sử dụng loops và hot cues cho creative transitions

4. **Ghi Âm**
   - Nhấn REC MIX để bắt đầu ghi
   - Mix như bình thường
   - Dừng ghi và tải file WAV về

### Workflow Nâng Cao

#### Stem Remixing
1. Load track vào deck
2. Mở Stems Modal
3. Nhấn "SEPARATE STEMS"
4. Chọn engine (SPECTRAL hoặc DEMUCS)
5. Chờ xử lý hoàn tất
6. Mute/solo/điều chỉnh volume từng stem
7. Tạo acapella mix hoặc instrumental remix

#### Creative FX Chains
1. Route Deck A qua FX Unit 1 (ECHO)
2. Route Master qua FX Unit 2 (FILTER)
3. Automate FX parameters theo beat
4. Sử dụng PAD FX cho momentary effects

#### Live Mashups
1. Load 2 tracks có BPM gần nhau
2. SYNC cả 2 decks
3. Tạo 4-bar loop trên Deck A
4. Sử dụng stems để lấy vocals từ Deck B
5. Mix vocals + instrumental = mashup

---

## 🤝 Đóng Góp

Mọi đóng góp đều được chào đón! Các bạn có thể:

- 🐛 Báo lỗi qua GitHub Issues
- 💡 Đề xuất tính năng mới
- 🔧 Gửi Pull Request
- 📖 Cải thiện tài liệu
- 🎨 Thiết kế UI/UX

---

## 🙏 Credits & Nguồn Tham Khảo

- **Web Audio API**: [MDN Documentation](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
- **Demucs**: [Meta AI Research](https://github.com/facebookresearch/demucs)
- **Pioneer DJ**: Inspiration for hardware design
- **Tailwind CSS**: UI styling framework
- **React**: UI library

---

<div align="center">

**Được xây dựng với ❤️ bởi cộng đồng DJ & Web Audio**

⭐ **Nếu bạn thấy dự án hữu ích, hãy cho một ngôi sao!** ⭐

</div>
