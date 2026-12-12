# Activar el lector de enlaces (una sola vez)

Sirve para **Importar desde un enlace** y para llenar datos al pegar un link de Amazon en **Publicar**.

## 1. Crear la función en Supabase
1. Entra a tu proyecto en Supabase y abre **Edge Functions** (menú izquierdo).
2. Toca **Deploy a new function** › **Via Editor**.
3. En el nombre escribe exactamente: `product-info`
4. Borra el código de ejemplo y pega todo el contenido de [`index.ts`](index.ts) (ábrelo, toca **Raw**, copia todo).
5. Toca **Deploy function**.
6. Entra a la función › **Details** (o Settings) y **apaga "Verify JWT" / "Enforce JWT verification"**. La función ya revisa por su cuenta que seas del equipo del panel.

## 2. (Opcional, recomendado) Lectura inteligente con Claude
Para páginas que no traen los datos en un formato estándar, la función le pide a Claude que lea el texto.
1. Entra a <https://platform.claude.com> con una cuenta (es distinta a la de claude.ai), carga algo de crédito en **Billing** y crea una llave en **API Keys**. Cada lectura cuesta una fracción de centavo.
2. En Supabase: **Edge Functions › Secrets** (o Project Settings › Edge Functions) › **Add new secret**.
   - Nombre: `ANTHROPIC_API_KEY`
   - Valor: la llave que copiaste (empieza por `sk-ant-`).
3. Guarda. No hace falta volver a desplegar.

La llave queda solo en Supabase; nunca la pegues en el código ni en el panel.

## Qué lee
- **Amazon**: título, foto y precios (Amazon a veces bloquea a los servidores; si pasa, llena a mano).
- **ofertu.co**: título, foto, precio antes y de oferta en pesos, código, tienda y envío.
- **Otras páginas**: primero los datos estándar (og:, JSON-LD); si falta el precio y configuraste la llave, Claude lee el texto.
