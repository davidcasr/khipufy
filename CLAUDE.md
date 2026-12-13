# CLAUDE.md

Responde en español. El código, los nombres y los mensajes de commit van en inglés.

**Contexto del producto**: si existe `.contexto/contexto-khipufy.md`, léelo antes de empezar cualquier tarea de producto, diseño o arquitectura. Tiene el roadmap, el alcance del MVP, las reglas del hackatón, la marca y el prompt de arranque. No está en git a propósito.

## Qué es

Khipufy lee los repos de una empresa y arma un grafo de tres capas (sistema, producto y personas) sin instrumentar nada. Es una entrada al hackatón AWS "Amplify Your Ideas".

## Stack

- **AWS Amplify Gen 3**, CLI `aws amplifygen3`. No es Gen 2: nada de `amplify/data/resource.ts`, AppSync, DynamoDB, Cognito ni CDK.
- **Next.js 16.5** (App Router, TypeScript) y Node 24.
- **Postgres administrado** de Amplify: grafo en tablas de nodos y aristas, RLS por empresa y pgvector. Esquema en migraciones SQL.
- **Better Auth** del backend de Amplify.
- **Bedrock** con la integración de Amplify (sin llaves) y **AI SDK** (`@ai-sdk/amazon-bedrock`, `streamText`).
- **Escaneo en Lambda** desplegada con **SAM** (`functions/template.yaml`), una ejecución por repo.
- Región `us-east-2` (la asigna AWS al proyecto y no se puede cambiar). Usa siempre el perfil `khipufy` de la CLI (`--profile khipufy`), nunca `default`.

## Reglas

1. **Usa el skill `aws-amplify` del AWS Agent Toolkit** para todo lo de Amplify (lo exige el hackatón). No escribas de memoria la sintaxis de `amplify.jsonc`, las migraciones ni los comandos `amplifygen3`: consúltala en el skill.
2. **i18n EN/ES**: ningún texto visible escrito directo en el código. Todo va en `src/i18n/en.ts` y `src/i18n/es.ts`. Inglés por defecto.
3. **Tokens del sistema de diseño**, nunca colores ni tamaños sueltos. App oscura por defecto (sin `prefers-color-scheme`) y monocroma. Rojo, ámbar, verde y azul solo para estados del grafo. Geist y Geist Mono, espaciado de 4px. Las definiciones están en `docs/system-design.html`: léelas antes de tocar la interfaz y corre el agente `design-system-guardian` antes de abrir un PR que la cambie.
4. **GitHub solo con token de solo lectura** (Contents, Metadata, Pull requests). El token nunca llega al cliente ni a los logs.
5. **Nada de secretos en git**: ni `.env*`, ni `amplify_outputs.json`, ni credenciales de AWS. Si ves uno en un diff, detente y avisa.
6. **Capa gratuita**: el plan Basic pausa la app al agotar el cómputo. Despliega poco, deja el trabajo pesado en Lambda y mide el gasto de Bedrock.
7. **Infraestructura como código**: todo lo de AWS queda en `amplify.jsonc`, `migrations/` o `functions/template.yaml`.
8. **RLS** en toda tabla con datos de una empresa.
9. **Código original**: no copies código de otros proyectos.
10. **Sin datos personales** reales en el código, los fixtures ni las capturas. El repo será público.
11. Pide confirmación antes de desplegar a producción o de crear recursos que cuesten dinero.

## Comandos

```bash
export AWS_PROFILE=khipufy               # PowerShell: $env:AWS_PROFILE = "khipufy"
aws sts get-caller-identity
aws amplifygen3 local run              # app y backend en local (requiere Docker)
aws amplifygen3 deploy                 # despliegue a preview
aws amplifygen3 deploy --env production
aws amplifygen3 logs get
aws amplifygen3 app get                # estado y consumo del plan
sam build -t functions/template.yaml && sam deploy
npm run dev | npm run lint | npm run build
```

## Documentación

- Vive en `docs/`, en inglés y Markdown: `features/` (qué hace hoy), `decisions/` (por qué) y `log/` (qué pasó). Antes de cambiar la arquitectura, lee `docs/decisions/`.
- Si cambias un comportamiento documentado, actualiza su documento en el mismo PR.
- Al cerrar una tarea con cambios, un deploy o algo aprendido, agrega una entrada en `docs/log/` con el skill `write-docs`. No uses `.contexto/` como bitácora.

## Reglas de Next.js

@AGENTS.md

## Reglas de AWS

@.cursor/rules/aws-starter-rules.mdc
