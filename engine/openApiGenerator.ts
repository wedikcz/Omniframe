import { MODELS_REGISTRY } from '../src/config/models.registry.ts';
import type { CustomEndpointDTO } from '../src/lib/studioTypes.ts';

function toPythonStringLiteral(value: string): string {
  return JSON.stringify(String(value ?? ''));
}

function toSafePythonFunctionName(slug: string): string {
  const cleaned = slug.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned || /^[0-9]/.test(cleaned)) {
    return `ep_${cleaned || 'custom'}`;
  }
  return `custom_${cleaned}`;
}

export function buildOpenApiSpec(input: {
  baseUrl: string;
  customEndpoints: CustomEndpointDTO[];
}): Record<string, unknown> {
  const paths: Record<string, unknown> = {
    '/api/health': {
      get: {
        tags: ['System'],
        summary: 'Stav studia, ComfyUI, LM Studio a databáze',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/api/models': {
      get: {
        tags: ['Catalog'],
        summary: 'Seznam všech modelů ve Smart Catalogu',
        parameters: [
          {
            name: 'category',
            in: 'query',
            schema: { type: 'string' },
            required: false,
          },
        ],
        responses: { '200': { description: 'Seznam modelů' } },
      },
    },
    '/api/workflows/{modelId}': {
      get: {
        tags: ['Catalog'],
        summary: 'ComfyUI API JSON workflow šablona pro vybraný model',
        parameters: [{ name: 'modelId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Workflow JSON' }, '404': { description: 'Model nenalezen' } },
      },
    },
    '/api/key': {
      get: {
        tags: ['Personal Master Key'],
        summary: 'Načíst metadata osobního Master Key (vyžaduje Google přihlášení)',
        security: [{ FirebaseBearer: [] }],
        responses: { '200': { description: 'Metadata klíče' }, '401': { description: 'Neautorizováno' } },
      },
    },
    '/api/key/rotate': {
      post: {
        tags: ['Personal Master Key'],
        summary: 'Vygenerovat nebo zrotovat hlavní osobní klíč of_master_*',
        security: [{ FirebaseBearer: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { label: { type: 'string', example: 'Hlavní osobní klíč' } },
              },
            },
          },
        },
        responses: { '200': { description: 'Klíč vygenerován (zobrazen jednou)' } },
      },
    },
    '/api/key/webhook': {
      patch: {
        tags: ['Personal Master Key'],
        summary: 'Nastavit cílové webhook URL pro podepsané HMAC-SHA256 eventy',
        security: [{ FirebaseBearer: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { webhookUrl: { type: 'string', nullable: true } },
              },
            },
          },
        },
        responses: { '200': { description: 'Webhook uložen' } },
      },
    },
    '/api/key/test-event': {
      post: {
        tags: ['Personal Master Key'],
        summary: 'Odeslat testovací hybridní event přes SSE a webhook',
        security: [{ FirebaseBearer: [] }],
        responses: { '200': { description: 'Testovací event odeslán' } },
      },
    },
    '/v1/models': {
      get: {
        tags: ['Unified Gateway /v1'],
        summary: 'OpenAI-kompatibilní seznam modelů',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        responses: { '200': { description: 'Seznam modelů' } },
      },
    },
    '/v1/chat/completions': {
      post: {
        tags: ['Unified Gateway /v1'],
        summary: 'OpenAI-kompatibilní LLM a Magic Prompt Enhancer',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['messages'],
                properties: {
                  model: { type: 'string', default: 'lmstudio-llama3' },
                  messages: {
                    type: 'array',
                    items: {
                      type: 'object',
                      required: ['role', 'content'],
                      properties: {
                        role: { type: 'string', example: 'user' },
                        content: { type: 'string', example: 'Noční jízda v dešti po Praze' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Chat completion odpověď' } },
      },
    },
    '/v1/images/generations': {
      post: {
        tags: ['Unified Gateway /v1'],
        summary: 'Generování obrázků (FLUX.1, SDXL, Inpaint)',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/MediaRequest' },
            },
          },
        },
        responses: { '200': { description: 'Vygenerovaný obrázek' } },
      },
    },
    '/v1/videos/generations': {
      post: {
        tags: ['Unified Gateway /v1'],
        summary: 'Generování videa (Seedance 2.5 PRO, Wan 2.2, kamera vektory)',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/MediaRequest' },
            },
          },
        },
        responses: { '200': { description: 'Vygenerované video' } },
      },
    },
    '/v1/audio/speech': {
      post: {
        tags: ['Unified Gateway /v1'],
        summary: 'Hlas, SFX a Lip-Sync (F5-TTS, Fish Speech, MMAudio, LatentSync)',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['input'],
                properties: {
                  model: { type: 'string', default: 'f5-tts' },
                  input: { type: 'string' },
                  emotion: { type: 'string', default: 'warm' },
                  speed: { type: 'number', default: 1.0 },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Audio náhled' } },
      },
    },
    '/v1/workflows/run': {
      post: {
        tags: ['Unified Gateway /v1'],
        summary: 'Přímé spuštění vlastního ComfyUI API JSON grafu',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['workflow'],
                properties: {
                  modelId: { type: 'string', default: 'flux-1-dev' },
                  prompt: { type: 'string' },
                  seed: { type: 'integer', default: 42 },
                  workflow: { type: 'object' },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Výsledek spuštění grafu' } },
      },
    },
    '/v1/pipelines/run': {
      post: {
        tags: ['Pipeline Automation'],
        summary: 'Řetězení celé pipeline jedním voláním (text → obrázek → video → zvuk → upscale)',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/PipelineRunRequest' },
            },
          },
        },
        responses: { '200': { description: 'Výsledky všech kroků pipeline' } },
      },
    },
    '/v1/hooks/emit': {
      post: {
        tags: ['Hybrid Events'],
        summary: 'Manuální emitace hybridního eventu do SSE proudu a webhooku',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  eventType: { type: 'string', example: 'studio.custom' },
                  summary: { type: 'string', example: 'Spuštěna automatizace' },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Event odeslán' } },
      },
    },
    '/v1/events/stream': {
      get: {
        tags: ['Hybrid Events'],
        summary: 'Živý Server-Sent Events (SSE) proud všech serverových eventů',
        responses: { '200': { description: 'text/event-stream' } },
      },
    },
    '/api/events/history': {
      get: {
        tags: ['Hybrid Events'],
        summary: 'Historie zachycených serverových eventů',
        responses: { '200': { description: 'Pole eventů' } },
      },
    },
    '/api/events/replay': {
      post: {
        tags: ['Hybrid Events'],
        summary: 'Znovu přehrát vybraný event do SSE proudu a webhooku',
        security: [{ FirebaseBearer: [] }],
        responses: { '200': { description: 'Event znovu odeslán' } },
      },
    },
    '/api/custom-endpoints': {
      get: {
        tags: ['Custom Endpoints'],
        summary: 'Seznam uživatelských /v1/custom/* endpointů',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        responses: { '200': { description: 'Seznam endpointů' } },
      },
      post: {
        tags: ['Custom Endpoints'],
        summary: 'Vytvořit nový vlastní endpoint /v1/custom/{slug}',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/CustomEndpointCreate' },
            },
          },
        },
        responses: { '201': { description: 'Endpoint vytvořen' } },
      },
    },
    '/api/custom-endpoints/{id}': {
      patch: {
        tags: ['Custom Endpoints'],
        summary: 'Upravit nebo přepnout stav vlastního endpointu',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Endpoint upraven' } },
      },
      delete: {
        tags: ['Custom Endpoints'],
        summary: 'Smazat vlastní endpoint',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Endpoint smazán' } },
      },
    },
    '/api/custom-endpoints/{id}/test': {
      post: {
        tags: ['Custom Endpoints'],
        summary: 'Živé testovací spuštění vlastního endpointu',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Výsledek testu a latence' } },
      },
    },
    '/v1/custom': {
      get: {
        tags: ['Custom Endpoints'],
        summary: 'Přehled všech aktivních uživatelských /v1/custom/* rout',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        responses: { '200': { description: 'Seznam aktivních custom rout' } },
      },
    },
    '/v1/custom/{slug}': {
      post: {
        tags: ['Custom Endpoints'],
        summary: 'Spuštění libovolného uživatelského endpointu podle slug',
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  input: { type: 'string' },
                  variables: { type: 'object', additionalProperties: { type: 'string' } },
                  aspect_ratio: { type: 'string', default: '16:9' },
                  seed: { type: 'integer' },
                },
              },
            },
          },
        },
        responses: { '200': { description: 'Výsledek spuštění vlastního endpointu' } },
      },
    },
    '/openapi.json': {
      get: {
        tags: ['Exports'],
        summary: 'Kompletní OpenAPI 3.1 specifikace JSON',
        responses: { '200': { description: 'OpenAPI 3.1 JSON' } },
      },
    },
    '/v1/export/fastapi.py': {
      get: {
        tags: ['Exports'],
        summary: 'Vygenerovaný FastAPI Python gateway & proxy soubor ke stažení',
        responses: { '200': { description: 'text/x-python' } },
      },
    },
    '/api/jobs/generate': {
      post: {
        tags: ['Studio Jobs'],
        summary: 'Asynchronní generování s živým SSE průběhem (zdarma bez odečtu kreditů)',
        responses: { '202': { description: 'Úloha zařazena do fronty' } },
      },
    },
    '/api/lora/train': {
      post: {
        tags: ['LoRA Lab'],
        summary: 'Spuštění tréninku vlastního LoRA adaptéru',
        security: [{ FirebaseBearer: [] }],
        responses: { '202': { description: 'Trénink zařazen' } },
      },
    },
    '/api/community/remixes': {
      get: {
        tags: ['Gallery'],
        summary: 'Seznam sdílených šablon Explore & Remix',
        responses: { '200': { description: 'Pole remixů' } },
      },
      post: {
        tags: ['Gallery'],
        summary: 'Publikovat aktuální výsledek do galerie',
        security: [{ FirebaseBearer: [] }],
        responses: { '201': { description: 'Publikováno' } },
      },
    },
    '/v1/osint/dns': {
      get: {
        tags: ['OSINT & Open-Weight'],
        summary: 'Živé DNS záznamy domény (A, AAAA, MX, TXT, NS, CNAME) s SSRF ochranou',
        parameters: [{ name: 'domain', in: 'query', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'DNS záznamy' } },
      },
    },
    '/v1/osint/tls': {
      get: {
        tags: ['OSINT & Open-Weight'],
        summary: 'Kontrola TLS/SSL certifikátu na portu 443',
        parameters: [{ name: 'domain', in: 'query', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Detaily certifikátu' } },
      },
    },
    '/v1/osint/headers': {
      get: {
        tags: ['OSINT & Open-Weight'],
        summary: 'Audit bezpečnostních HTTP hlaviček a skóre A–D',
        parameters: [{ name: 'domain', in: 'query', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Skóre a doporučení' } },
      },
    },
    '/v1/osint/rdap': {
      get: {
        tags: ['OSINT & Open-Weight'],
        summary: 'Veřejné RDAP / WHOIS údaje domény bez API klíče',
        parameters: [{ name: 'domain', in: 'query', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'RDAP záznam' } },
      },
    },
    '/v1/osint/hf-models': {
      get: {
        tags: ['OSINT & Open-Weight'],
        summary: 'Živé vyhledávání open-weight modelů na HuggingFace s licencemi',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'task', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Seznam HuggingFace modelů' } },
      },
    },
    '/v1/tools/recommend': {
      get: {
        tags: ['OSINT & Open-Weight'],
        summary: 'Chytré doporučení bezplatného Open-Weight modelu nebo OSINT nástroje podle úlohy',
        parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }],
        responses: { '200': { description: 'Doporučené nástroje a modely' } },
      },
    },
    '/v1/tools/custom': {
      get: {
        tags: ['OSINT & Open-Weight'],
        summary: 'Vlastní nástroje a modely uživatele uložené v Cloud SQL',
        security: [{ MasterKeyBearer: [] }, { FirebaseBearer: [] }],
        responses: { '200': { description: 'Seznam vlastních nástrojů' } },
      },
      post: {
        tags: ['OSINT & Open-Weight'],
        summary: 'Přidat vlastní bezplatný / open-weight nástroj nebo endpoint',
        security: [{ MasterKeyBearer: [] }, { FirebaseBearer: [] }],
        responses: { '201': { description: 'Nástroj uložen' } },
      },
    },
    '/api/dreamina/text-to-template': {
      post: {
        tags: ['Dreamina Studio'],
        summary: 'Vygenerování více-scénové časové osy z textového popisu',
        responses: { '200': { description: 'Šablona časové osy' } },
      },
    },
    '/api/dreamina/beat-sync': {
      post: {
        tags: ['Dreamina Studio'],
        summary: 'Zarovnání videoklipů přesně na BPM rytmus hudby',
        responses: { '200': { description: 'Zarovnané klipy' } },
      },
    },
  };

  for (const ep of input.customEndpoints) {
    paths[`/v1/custom/${ep.slug}`] = {
      post: {
        tags: ['Moje Custom Endpointy'],
        summary: ep.name,
        description: ep.description || `Typ: ${ep.targetType}, Model: ${ep.modelId}`,
        security: [{ MasterKeyBearer: [] }, { MasterKeyHeader: [] }, { FirebaseBearer: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  input: { type: 'string', example: 'Vaše zadání' },
                  variables: { type: 'object', additionalProperties: { type: 'string' } },
                  aspect_ratio: { type: 'string', default: ep.defaultAspectRatio },
                  seed: { type: 'integer' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: `Výsledek z modelu ${ep.modelId}` },
        },
      },
    };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'OmniFrame AI — Hybrid Super-Studio API',
      version: '2.0.0',
      description:
        'Jednotná OpenAPI 3.1 specifikace pro osobní Master Key (of_master_*), /v1/* gateway, řetězení pipeline jedním voláním, vlastní /v1/custom/* endpointy a živé SSE eventy. Bez kreditových limitů.',
    },
    servers: [{ url: input.baseUrl, description: 'Aktivní instance OmniFrame' }],
    components: {
      securitySchemes: {
        MasterKeyBearer: {
          type: 'http',
          scheme: 'bearer',
          description: 'Osobní klíč of_master_... v hlavičce Authorization',
        },
        MasterKeyHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'x-omniframe-key',
          description: 'Osobní klíč of_master_... v hlavičce x-omniframe-key',
        },
        FirebaseBearer: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Firebase ID Token po přihlášení účtem Google',
        },
      },
      schemas: {
        MediaRequest: {
          type: 'object',
          required: ['prompt'],
          properties: {
            model: {
              type: 'string',
              enum: MODELS_REGISTRY.map((m) => m.id),
            },
            prompt: { type: 'string' },
            negative_prompt: { type: 'string' },
            aspect_ratio: {
              type: 'string',
              enum: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
              default: '16:9',
            },
            seed: { type: 'integer' },
          },
        },
        PipelineRunRequest: {
          type: 'object',
          required: ['prompt'],
          properties: {
            name: { type: 'string', default: 'Kompletní pipeline' },
            prompt: { type: 'string' },
            aspect_ratio: {
              type: 'string',
              enum: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
              default: '16:9',
            },
            seed: { type: 'integer' },
            steps: {
              type: 'array',
              items: {
                type: 'object',
                required: ['kind', 'modelId'],
                properties: {
                  kind: { type: 'string', enum: ['text', 'image', 'video', 'audio', 'upscale'] },
                  modelId: { type: 'string' },
                },
              },
            },
          },
        },
        CustomEndpointCreate: {
          type: 'object',
          required: ['slug', 'name', 'targetType', 'modelId'],
          properties: {
            slug: { type: 'string', pattern: '^[a-z0-9][a-z0-9-_]{1,62}$' },
            name: { type: 'string' },
            description: { type: 'string' },
            targetType: { type: 'string', enum: ['prompt', 'image', 'video', 'audio', 'workflow', 'pipeline'] },
            modelId: { type: 'string' },
            promptTemplate: { type: 'string', default: '{{input}}' },
            defaultAspectRatio: { type: 'string', default: '16:9' },
          },
        },
      },
    },
    paths,
  };
}

export function buildFastApiPythonSource(input: {
  baseUrl: string;
  customEndpoints: CustomEndpointDTO[];
}): string {
  const customRoutes = input.customEndpoints
    .filter((ep) => ep.enabled)
    .map((ep) => {
      const fnName = toSafePythonFunctionName(ep.slug);
      const summaryLit = toPythonStringLiteral(ep.name);
      const descLit = toPythonStringLiteral(ep.description || `Custom endpoint (${ep.targetType})`);
      const pathLit = toPythonStringLiteral(`/v1/custom/${ep.slug}`);
      return `
@app.post(${pathLit}, summary=${summaryLit}, description=${descLit}, tags=["Custom Endpoints"])
async def ${fnName}(payload: CustomCallRequest, authorization: Optional[str] = Header(default=None)):
    return await proxy_post(${pathLit}, payload.model_dump(exclude_none=True), authorization)
`;
    })
    .join('\n');

  return `"""
OmniFrame AI — Automaticky vygenerovaný FastAPI klient & proxy server
Spuštění:
  pip install fastapi uvicorn httpx pydantic
  export OMNIFRAME_BASE_URL=${toPythonStringLiteral(input.baseUrl)}
  export OMNIFRAME_MASTER_KEY="of_master_VAS_KLIC"
  uvicorn omniframe_fastapi:app --reload --port 8080
"""

from __future__ import annotations

import os
from typing import Any, Dict, List, Optional

import httpx
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

BASE_URL = os.getenv("OMNIFRAME_BASE_URL", ${toPythonStringLiteral(input.baseUrl)}).rstrip("/")
DEFAULT_KEY = os.getenv("OMNIFRAME_MASTER_KEY", "")

app = FastAPI(
    title="OmniFrame AI — Hybrid Super-Studio FastAPI",
    version="2.0.0",
    description="Jednotná FastAPI brána s osobním Master Key (of_master_*), pipeline řetězením a custom endpointy.",
)


class ChatMessage(BaseModel):
    role: str = "user"
    content: str


class ChatRequest(BaseModel):
    model: str = "lmstudio-llama3"
    messages: List[ChatMessage]


class MediaRequest(BaseModel):
    model: Optional[str] = None
    prompt: str
    negative_prompt: Optional[str] = "blurry, watermark"
    aspect_ratio: str = "16:9"
    seed: Optional[int] = None


class SpeechRequest(BaseModel):
    model: str = "f5-tts"
    input: str
    emotion: str = "warm"
    speed: float = 1.0


class WorkflowRequest(BaseModel):
    modelId: str = "flux-1-dev"
    prompt: str = "ComfyUI workflow"
    seed: int = 42
    workflow: Dict[str, Any]


class PipelineStep(BaseModel):
    kind: str = Field(..., pattern="^(text|image|video|audio|upscale)$")
    modelId: str


class PipelineRequest(BaseModel):
    name: str = "Kompletní pipeline"
    prompt: str
    aspect_ratio: str = "16:9"
    seed: Optional[int] = None
    steps: Optional[List[PipelineStep]] = None


class HookRequest(BaseModel):
    eventType: str = "studio.custom"
    summary: str = "Event z FastAPI"


class CustomCallRequest(BaseModel):
    input: str = ""
    variables: Optional[Dict[str, str]] = None
    aspect_ratio: Optional[str] = None
    seed: Optional[int] = None


def resolve_headers(authorization: Optional[str]) -> Dict[str, str]:
    token = authorization or (f"Bearer {DEFAULT_KEY}" if DEFAULT_KEY else "")
    if not token:
        raise HTTPException(status_code=401, detail="Chybí osobní Master Key (OMNIFRAME_MASTER_KEY nebo Bearer header).")
    return {"Authorization": token, "Content-Type": "application/json"}


async def proxy_post(path: str, body: Dict[str, Any], authorization: Optional[str]) -> Dict[str, Any]:
    async with httpx.AsyncClient(timeout=120.0) as client:
        res = await client.post(f"{BASE_URL}{path}", json=body, headers=resolve_headers(authorization))
        if res.status_code >= 400:
            raise HTTPException(status_code=res.status_code, detail=res.text)
        return res.json()


@app.get("/health", tags=["System"])
async def health():
    async with httpx.AsyncClient(timeout=15.0) as client:
        res = await client.get(f"{BASE_URL}/api/health")
        return res.json()


@app.get("/v1/models", tags=["Unified Gateway /v1"])
async def list_models(authorization: Optional[str] = Header(default=None)):
    async with httpx.AsyncClient(timeout=30.0) as client:
        res = await client.get(f"{BASE_URL}/v1/models", headers=resolve_headers(authorization))
        if res.status_code >= 400:
            raise HTTPException(status_code=res.status_code, detail=res.text)
        return res.json()


@app.post("/v1/chat/completions", tags=["Unified Gateway /v1"])
async def chat_completions(payload: ChatRequest, authorization: Optional[str] = Header(default=None)):
    return await proxy_post("/v1/chat/completions", payload.model_dump(), authorization)


@app.post("/v1/images/generations", tags=["Unified Gateway /v1"])
async def images_generations(payload: MediaRequest, authorization: Optional[str] = Header(default=None)):
    return await proxy_post("/v1/images/generations", payload.model_dump(exclude_none=True), authorization)


@app.post("/v1/videos/generations", tags=["Unified Gateway /v1"])
async def videos_generations(payload: MediaRequest, authorization: Optional[str] = Header(default=None)):
    return await proxy_post("/v1/videos/generations", payload.model_dump(exclude_none=True), authorization)


@app.post("/v1/audio/speech", tags=["Unified Gateway /v1"])
async def audio_speech(payload: SpeechRequest, authorization: Optional[str] = Header(default=None)):
    return await proxy_post("/v1/audio/speech", payload.model_dump(), authorization)


@app.post("/v1/workflows/run", tags=["Unified Gateway /v1"])
async def workflows_run(payload: WorkflowRequest, authorization: Optional[str] = Header(default=None)):
    return await proxy_post("/v1/workflows/run", payload.model_dump(), authorization)


@app.post("/v1/pipelines/run", tags=["Pipeline Automation"])
async def pipelines_run(payload: PipelineRequest, authorization: Optional[str] = Header(default=None)):
    return await proxy_post("/v1/pipelines/run", payload.model_dump(exclude_none=True), authorization)


@app.post("/v1/hooks/emit", tags=["Hybrid Events"])
async def hooks_emit(payload: HookRequest, authorization: Optional[str] = Header(default=None)):
    return await proxy_post("/v1/hooks/emit", payload.model_dump(), authorization)


@app.get("/v1/events/stream", tags=["Hybrid Events"])
async def events_stream(authorization: Optional[str] = Header(default=None)):
    headers = resolve_headers(authorization)

    async def iter_sse():
        async with httpx.AsyncClient(timeout=None) as client:
            async with client.stream("GET", f"{BASE_URL}/v1/events/stream", headers=headers) as resp:
                async for chunk in resp.aiter_text():
                    yield chunk

    return StreamingResponse(iter_sse(), media_type="text/event-stream")
${customRoutes || "\n# Zatím žádné aktivní uživatelské /v1/custom/* endpointy — vytvořte je v sekci API & Automatizace.\n"}`;
}
