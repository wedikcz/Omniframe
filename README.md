# OmniFrame AI — All-in-One Open-Weight Super-Studio (Zdarma & Bez limitů)

**OmniFrame AI** spojuje **8 profesionálních sekcí** do jednoho jednotného studia bez placených API klíčů, bez odečtu kreditů a s vlastním osobním klíčem (**Master Key `of_master_*`**) místo placených tokenů třetích stran.

---

## 8 hlavních sekcí studia

1. **Kino** — **OWN-Seedance 2.5 PRO** (Start & End snímky, reference postavy/stylu, nativní Audio Sync, Multi-Shot až 20 s), Wan 2.2/2.1, LTX-Video Open-Weight, HunyuanVideo, **dávkové generování 1–8 variant** (náhodné seedy nebo offset `+1`, `+10`, `+100` i vlastní krok) a **boční synchronizovaný porovnávač až 4 klipů** s rychlým smazáním a tlačítkem **Zpět (Undo)**.
2. **Dreamina Studio (zdarma klon CapCut / Dreamina)** — více-stopá časová osa (Video, Titulky, Audio), beat markery & **Střih na beat (BPM)**, **Text-to-Template**, **AI titulky** (*Karaoke / Bold Pop / Neon Glow / Minimal*), **Lip-Sync Avatar**, interaktivní **Motion Brush**, galerie šablon s remixem, ukládání projektů do PostgreSQL a **export bez vodoznaku** pro TikTok, Reels, Shorts (60 fps) a YouTube 4K.
3. **Plátno** — **FLUX.1 Kontext Open** (náhrada za placené PRO), FLUX.1 dev/schnell, SDXL Inpaint, outpainting a 4K obnova SUPIR / CodeFormer.
4. **Zvuk** — **Kokoro-82M TTS**, F5-TTS, Fish Speech, **MMAudio** auto-foley, **ACE-Step** hudba a **LatentSync / MuseTalk** lip-sync.
5. **LoRA Lab** — příprava datasetu, trigger word, rank/steps/LR a konfigurace tréninku.
6. **Uzly** — vizuální SVG editor ComfyUI grafu s živým JSON inspektorem.
7. **AI Nástroje & OSINT** — **reálná SSRF-safe OSINT analýza** (DNS, TLS/SSL, HTTP bezpečnostní hlavičky se známkou A–D, RDAP/WHOIS), **100 % prohlížečový EXIF inspektor a čistič metadat**, živé vyhledávání **HuggingFace Open-Weight** modelů s kontrolou licencí, **Whisper Large v3 Turbo**, **DeepSeek-R1 14B**, **Qwen 2.5 Coder 32B**, **BRIA RMBG-2.0**, **Hunyuan3D 2.0**, **Microsoft TRELLIS 3D**, **PaddleOCR + Docling**, **BGE-M3** a přidávání **vlastních nástrojů** do PostgreSQL.
8. **API & Automatizace** — osobní **Master Key `of_master_*`** (SHA-256 v DB), vlastní **`/v1/custom/*`** endpointy, jednokrokové řetězení pipeline (*text → obrázek → video → zvuk*), živý **SSE** stream, HMAC webhooky, **OpenAPI 3.1** (`/openapi.json` · 37 cest), export **FastAPI Python** (`/v1/export/fastapi.py`) a **Návody pro začátečníky**.

---

## Rychlé spuštění na vlastním PC (bez GPU i s GPU)

### 1. Základní spuštění (Cloud SQL / PostgreSQL + automatická živá simulace)
```bash
cp .env.example .env
# Vyplňte SQL_* proměnné (ComfyUI, Ollama a LM Studio jsou volitelné)
npm install
npm run dev
```
Studio poběží na `http://127.0.0.1:3000`. Pokud lokální GPU služby neběží, studio se plynule přepne do živé simulace zdarma.

### 2. Docker Compose (vše na jednom místě — profily)
```bash
# Základní stack (OmniFrame + PostgreSQL + Redis, bez GPU)
docker compose up --build

# S lokální Ollamou (CPU nebo GPU)
docker compose --profile ollama up --build

# Plný GPU stack (ComfyUI + Ollama GPU + vLLM OpenAI-compatible)
bash workers/comfy-gpu/download_models.sh
docker compose --profile gpu up --build
```

---

## Průvodce Free-Tier cloudovým / serverovým nasazením

Kompletní stack můžete provozovat prakticky za **0 Kč / měsíc** kombinací bezplatných limitů:

| Služba | Doporučená Free-Tier varianta | Poznámka |
| :--- | :--- | :--- |
| **Web + Express API** | Google Cloud Run / Render / Railway / Fly.io | `npm run build` a start `node server.ts` na portu `3000`. |
| **PostgreSQL databáze** | Neon.tech / Supabase Free / Cloud SQL | Stačí nastavit `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`. |
| **Autentizace** | Firebase Authentication (Spark plán) | Google Sign-In zdarma pro správu účtů a Master Key. |
| **Úložiště médií** | Cloudflare R2 (10 GB zdarma, 0 egress) | `STORAGE_PROVIDER=r2` a vyplnit `STORAGE_*`. |
| **Open-Weight GPU worker** | Oracle Cloud Always Free (CPU/Ollama) / Kaggle / Colab / lokální PC přes Cloudflare Tunnel | Nasdílejte lokální `COMFYUI_URL` nebo `OLLAMA_URL` bezpečně přes `cloudflared tunnel`. |
| **OSINT & HuggingFace** | Běží přímo v Node.js bez externích klíčů | DNS, TLS, HTTP hlavičky, RDAP.org a HuggingFace API s SSRF ochranou. |

### Bezpečnostní checklist pro nasazení
- Nikdy necommitujte `.env` ani vlastní `of_master_*` klíče.
- Nastavte `OMNIENGINE_WEBHOOK_SECRET` na silný náhodný řetězec.
- Všechny `/api/osint/*` a `/v1/osint/*` dotazy automaticky blokují `localhost`, `127.0.0.1`, `169.254.169.254` a privátní IP rozsahy.
