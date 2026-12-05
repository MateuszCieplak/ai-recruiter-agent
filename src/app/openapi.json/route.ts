import { APP_URL } from "../docs/config";

/**
 * GET /openapi.json — publiczny opis REST API (OpenAPI 3.1), np. do podpięcia agenta jako
 * „Action” we własnym GPT w ChatGPT. Nie zawiera żadnych sekretów; token podaje się osobno.
 */
const spec = {
  openapi: "3.1.0",
  info: {
    title: "Mateusz Cieplak – agent rekrutacyjny",
    version: "1.0.0",
    description:
      "Agent AI odpowiadający w imieniu Mateusza Cieplaka na pytania o jego CV, doświadczenie, projekty, umiejętności i warunki współpracy. Odpowiada wyłącznie na podstawie zweryfikowanego profilu i mówi wprost, gdy czegoś nie wie.",
  },
  servers: [{ url: APP_URL }],
  security: [{ bearerAuth: [] }],
  paths: {
    "/api/v1/chat": {
      post: {
        operationId: "askCandidate",
        summary: "Zadaj pytanie agentowi Mateusza",
        description:
          "Wysyła pytanie rekrutera i zwraca odpowiedź agenta. Aby kontynuować rozmowę, przekaż conversation_id z poprzedniej odpowiedzi.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["message"],
                properties: {
                  message: {
                    type: "string",
                    minLength: 1,
                    maxLength: 1000,
                    description: "Pytanie o kandydaturę Mateusza (po polsku lub angielsku).",
                  },
                  conversation_id: {
                    type: "string",
                    maxLength: 64,
                    description: "Identyfikator rozmowy z poprzedniej odpowiedzi (opcjonalny).",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Odpowiedź agenta.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["answer", "conversation_id"],
                  properties: {
                    answer: { type: "string", description: "Odpowiedź agenta w 1. osobie." },
                    conversation_id: { type: "string", description: "Przekaż w kolejnym pytaniu." },
                    model: { type: "string" },
                    usage: {
                      type: "object",
                      properties: {
                        input_tokens: { type: "integer" },
                        output_tokens: { type: "integer" },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { $ref: "#/components/responses/Error" },
          "401": { $ref: "#/components/responses/Error" },
          "429": { $ref: "#/components/responses/Error" },
          "503": { $ref: "#/components/responses/Error" },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", description: "Token API otrzymany od Mateusza." },
    },
    responses: {
      Error: {
        description: "Błąd w formacie { error: { code, message } }.",
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                error: {
                  type: "object",
                  properties: { code: { type: "string" }, message: { type: "string" } },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

export function GET(): Response {
  return Response.json(spec, { headers: { "Cache-Control": "public, max-age=3600" } });
}
