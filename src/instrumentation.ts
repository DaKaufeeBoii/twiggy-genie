import { registerOTel } from "@vercel/otel";

export function register() {
  registerOTel({
    serviceName: "twiggy-genie",
    attributes: {
      "service.redaction": "enabled",
    },
  });
}
