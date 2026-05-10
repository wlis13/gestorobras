# GestorObras OCR Service

Servico Node.js separado para OCR de PDFs escaneados usando Google Vision.

## Seguranca

Nunca coloque o JSON da service account no GitHub, no app mobile ou no frontend.
Coloque o arquivo apenas no servidor OCR, por exemplo:

```text
ocr-service/google-ocr.json
```

Esse caminho ja esta ignorado pelo `.gitignore`.

## Configuracao local

```powershell
cd ocr-service
npm install
Copy-Item .env.example .env
```

Edite `.env`:

```env
PORT=8787
OCR_API_KEY=um-segredo-forte
GOOGLE_APPLICATION_CREDENTIALS=./google-ocr.json
MAX_PDF_BASE64_CHARS=10485760
MAX_PDF_PAGES=5
```

Coloque o JSON baixado do Google Cloud em:

```text
ocr-service/google-ocr.json
```

## Rodar

```powershell
npm run dev
```

Health check:

```powershell
Invoke-RestMethod http://localhost:8787/health
```

## Endpoint

```http
POST /ocr/pdf
Authorization: Bearer <OCR_API_KEY>
Content-Type: application/json
```

Body:

```json
{
  "name": "documento.pdf",
  "mimeType": "application/pdf",
  "base64": "JVBERi0x..."
}
```

Resposta:

```json
{
  "text": "Texto extraido...",
  "provider": "google-vision",
  "pages": [],
  "meta": {}
}
```

## Integracao com Supabase Edge Function

Configure os secrets da funcao `chat-question`:

```powershell
supabase secrets set PDF_OCR_ENDPOINT=https://SEU-OCR-SERVICE/ocr/pdf
supabase secrets set PDF_OCR_API_KEY=um-segredo-forte
supabase functions deploy chat-question
```

Quando um PDF escaneado for detectado, a Edge Function chamara esse servico automaticamente.
