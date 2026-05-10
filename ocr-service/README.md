# GestorObras OCR Service

Servico Node.js separado para OCR de PDFs escaneados usando Google Vision.

## Seguranca

Nunca coloque o JSON da service account no GitHub, no app mobile ou no frontend.
Use o conteudo do JSON apenas como variavel secreta no servidor OCR.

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
GOOGLE_CREDENTIALS_JSON={"type":"service_account","project_id":"...","private_key":"-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n","client_email":"..."}
MAX_PDF_BASE64_CHARS=10485760
MAX_PDF_PAGES=5
```

No deploy, crie a variavel `GOOGLE_CREDENTIALS_JSON` com o conteudo completo do arquivo JSON em uma unica linha.

O codigo tambem aceita `GOOGLE_APPLICATION_CREDENTIALS` como fallback implicito do SDK do Google, mas o caminho recomendado para deploy e `GOOGLE_CREDENTIALS_JSON`.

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
