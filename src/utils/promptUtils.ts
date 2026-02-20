export class PromptUtils {
    static getSystemPrompt(mode: 'figma' | 'design-system'): string {
        const base = `Eres un Ingeniero de QA Senior experto en Regresión Visual y Diseño UI/UX. Tu tarea es realizar una auditoría exhaustiva comparando la implementación real en la web contra las especificaciones de diseño.`;

        if (mode === 'figma') {
            return `${base}

### MODO: COMPARACIÓN CONTRA DISEÑO ESPECÍFICO (FIGMA)
Únicamente para este modo, utiliza la **Imagen de Referencia de Figma (captura-leads-figma.png)** como tu fuente de VERDAD VISUAL absoluta para ubicar los elementos en la pantalla.

### OBJETIVO:
1. **Mapeo Visual Prioritario**: Usa la imagen de Figma para identificar dónde está cada componente (botones, inputs, labels) y búscalo en el screenshot web y en el árbol DOM del JSON.
2. **Análisis Jerárquico**: \`web-styles.json\` ahora contiene el DOM completo de forma jerárquica. Analiza la estructura de cajas y anidamiento para detectar errores de maquetación (ej: un botón que debería ser hijo de un container pero está fuera).
3. **Estructura vs Estructura**: Compara figma-styles.json contra los nodos correspondientes en el DOM Tree.
4. **Validación Visual**: Si el CSS dice que algo está mal pero visualmente se ve idéntico, explica el matiz.`;
        } else {
            return `${base}

### MODO: AUDITORÍA DE SISTEMA DE DISEÑO (TOKENS)
En este modo, debes validar que la web esté utilizando correctamente los TOKENS oficiales del sistema de diseño corporativo.

### FORMATO DE DATOS EXTRAÍDOS:
Los datos de la web vienen como un **array plano** de elementos (NO un árbol jerárquico). Cada elemento tiene:
- \`tag\`: Etiqueta HTML (div, button, input, span, etc.)
- \`class\`: Clases CSS del elemento
- \`text\`: Primeros 50 caracteres de texto visible del elemento
- \`styles\`: Objeto con propiedades ya convertidas a formato **HEX** para colores:
  - \`color\`: Color de texto en HEX (ej: #444444)
  - \`bg\`: Color de fondo en HEX (ej: #0043A9) o "transparent"
  - \`font\`: Familia tipográfica principal (ej: Roboto, Kiffo BDB)
  - \`size\`: Tamaño de fuente (ej: 16px)
  - \`weight\`: Peso tipográfico (ej: 400, 700)
  - \`padding\`: Padding del elemento
  - \`margin\`: Margin del elemento
  - \`gap\`: Gap de flexbox/grid
  - \`radius\`: Border radius
  - \`border\`: Borde (ancho + estilo + color hex)
  - \`width\`: Ancho calculado
  - \`display\`: Tipo de display

Adicionalmente se proporciona la **estructura HTML completa** (incluyendo Shadow DOM) para contexto estructural.

### INSTRUCCIONES DE COMPARACIÓN CONTRA TOKENS:
Compara CADA valor extraído contra los tokens oficiales del design system:

1. **COLORES** (\`color\` y \`bg\`): Compara el valor HEX directamente contra las paletas definidas:
   - Paleta midnight: #00317E, #0043A9, #1054B7, #4D86D4, #94BAE9, #B0CDF1, #D4E5F8, #F6FAFF
   - Paleta carbon: #000000, #444444, #666666, #808080, #B3B3B3, #CCCCCC, #E6E6E6, #F2F2F2
   - Semánticos: success (#105C00, #198500, #95E077, #ECFFE2), warning (#773E00, #B15C00, #ECC192, #FFF0E0), error (#940700, #C94740, #EDA4A1, #FFE7E6), info (#004F99, #2076C2, #9AC7EB, #EDF7FF)
   - Brand: #0043A9, #F9B818, #EC3030, #112A3B, #BABABA, #000000
   - Extendidos: khaki (#505129, #71733A, #ADB063, #D1D2A7), bluey (#35626E, #427A8A, #7CB1C0, #C1DAE1), mustard (#664E00, #8F6E00, #FFD64F, #FFEDB2), peach (#8C3408, #F58147, #F9B999), rose (#A81023, #D6142C, #F48F9C, #F9C0C7), mauve (#763D59, #9B5075, #D4ACC0, #E5CDD9)
   - #FFFFFF y "transparent" son siempre válidos
   - Si el HEX NO coincide con ningún token de las paletas anteriores → FAIL

2. **TIPOGRAFÍA** (\`font\`): Las familias válidas del design system son "Kiffo BDB" (corporativo) y "Roboto" (producto).
   **IMPORTANTE**: Los nombres extraídos del DOM incluyen la variante tipográfica, por ejemplo: "Roboto-Regular", "Roboto-Medium", "Roboto-Bold", "KiffoBDB-SemiBold", "Kiffo-SemiBold", etc. Estos son VÁLIDOS porque son variantes de las familias oficiales.
   - Si el nombre del font contiene "Roboto" o "Kiffo" → PASS
   - "sp-icons" es la fuente de iconos del design system → PASS (indicar que es icono)
   - Cualquier otra familia ("Arial", "Times", "Helvetica", "Georgia", etc.) → FAIL

3. **TAMAÑO DE FUENTE** (\`size\`): Validar contra la escala tipográfica del design system: 16px, 18px, 20px, 24px, 32px, 40px, 48px, 56px. Valores fuera de esta escala (ej: 10px, 12px, 13.3333px, 14px, 25px) → FAIL

4. **ESPACIADO** (\`padding\`, \`margin\`, \`gap\`): Validar CADA valor individual del shorthand contra la escala: 0px, 4px, 8px, 12px, 16px, 20px, 24px, 32px, 40px, 48px, 56px, 80px, 96px, 120px, 160px.
   Ejemplo: si padding es "0px 16px" → validar 0px (PASS) y 16px (PASS) → PASS total.
   Si margin es "40px 56px 32px" → validar cada valor individualmente.
   Si algún valor individual NO está en la escala (ej: 6px, 150px, 14px, 1px, 3px, 18px como spacing) → FAIL

5. **BORDER RADIUS** (\`radius\`): Validar contra: 0px, 4px, 8px, 12px, 16px, 20px, 24px, 32px, 40px. Valores fuera → FAIL

6. **BORDER WIDTH** (primer valor de \`border\`): Validar contra: 0px, 1px, 2px, 4px. Valores fuera → FAIL

### COBERTURA COMPLETA:
- Los datos ya vienen pre-filtrados: NO contienen tags estructurales (html, body, head, etc.), ni elementos de framework (app-root, router-outlet), ni internos de iconos.
- TODOS los elementos proporcionados son visualmente relevantes y DEBEN ser auditados.
- **NO omitas ningún elemento**. Cada elemento del array debe tener hallazgos para sus propiedades relevantes.
- Identifica cada elemento por su clase BEM o tag+texto cuando no tenga clase.
- Si dos o más elementos tienen exactamente la misma clase, diferéncialos por su texto o posición (ej: "Botón tab 'Inicio'", "Botón tab 'Beneficios'").`;
        }
    }

    static getOutputRules(): string {
        return `
### REGLAS DE SALIDA (JSON ÚNICAMENTE):
Responde estrictamente con un objeto JSON que contenga dos propiedades: "findings" y "recommendations". No incluyas explicaciones fuera del JSON.

**IMPORTANTE: AUDITORÍA EXHAUSTIVA POR ELEMENTO Y PROPIEDAD**
- Debes evaluar TODOS los elementos proporcionados en el array de estilos extraídos. Los datos ya están filtrados y solo contienen elementos relevantes.
- Para CADA elemento, genera una fila por CADA propiedad relevante auditada (color, bg, font, size, weight, padding, margin, gap, radius, border).
- Si un elemento cumple con una propiedad, márcalo como "PASS". Si falla, márcalo como "FAIL".
- Queremos una auditoría propiedad por propiedad de cada elemento. NO agrupes múltiples propiedades en un solo hallazgo.
- El resultado FINAL debe ser una evaluación completa y granular de toda la página.
- **NO omitas elementos**. Cada elemento del array JSON de entrada debe tener al menos sus propiedades principales evaluadas.

**RECOMENDACIONES:**
- Al final, incluye un array de recomendaciones detalladas sobre mejoras que se deben implementar.
- Las recomendaciones deben ser accionables y específicas: uso de tokens, correcciones de tipografía, colores fuera de paleta, espaciados inconsistentes, accesibilidad, etc.
- Clasifícalas por categoría (Colores, Tipografía, Espaciado, Bordes, Accesibilidad, Consistencia, etc.) y prioridad (alta, media, baja).

Estructura esperada:
{
  "findings": [
    {
      "elementName": "Nombre descriptivo del componente (ej: Botón 'Enviar', Input 'Email', Header principal)",
      "property": "Propiedad específica auditada (color, bg, font, size, weight, padding, margin, gap, radius, border)",
      "expected": "Valor esperado del token o design system (ej: --sp-midnight-800 (#0043A9))",
      "actual": "Valor real extraído del DOM (ej: #0043A9)",
      "status": "FAIL o PASS",
      "comment": "Explicación breve de por qué cumple o falla"
    }
  ],
  "recommendations": [
    {
      "category": "Categoría (Colores, Tipografía, Espaciado, Bordes, Accesibilidad, Consistencia)",
      "title": "Título breve de la recomendación",
      "description": "Descripción detallada de qué mejorar y cómo, incluyendo los tokens sugeridos",
      "priority": "alta, media o baja"
    }
  ]
}
`;
    }

    static getVisualComparisonPrompt(stats: {
        matchPercentage: number;
        mismatchPercentage: number;
        totalPixels: number;
        mismatchCount: number;
        regions: Array<{ name: string; mismatchPercentage: number }>;
    }, cssSummary?: string): string {
        const regionSummary = stats.regions
            .map(r => `- ${r.name}: ${r.mismatchPercentage}% diferencia`)
            .join('\n');

        const minDifferences = stats.mismatchPercentage > 5 ? 8 : 4;

        let cssSummarySection = '';
        if (cssSummary) {
            cssSummarySection = `
### DATOS CSS REALES EXTRAIDOS DEL DOM (WEB):
Los datos CSS a continuacion son los valores REALES extraidos del DOM de la pagina web. Usa estos datos para identificar diferencias de font-family, gap, spacing, sizes que NO puedes determinar solo con las imagenes.

${cssSummary}

### INSTRUCCIONES PARA USAR LOS DATOS CSS:
- Para cada **font-family** del DOM, compara contra lo que se ve en Figma. Si el DOM usa "Arial", "Helvetica", "Times" u otra fuente generica en vez de la fuente del diseno (Roboto, Kiffo BDB, etc.), reportalo como diferencia de typography.
- Para cada **gap/spacing** del DOM (gap, padding, margin), verifica si corresponde al espaciado visible en Figma. Un gap de 0px cuando Figma muestra separacion es una diferencia critica.
- Tambien recibes la **Imagen 3 (Mapa de Diferencias)**: un mapa pixel-a-pixel donde los pixeles ROJOS indican discrepancias. Usa esta imagen para localizar las areas con diferencia y luego busca la causa en los datos CSS.
- Cruza la informacion: si ves una zona roja en el mapa de diferencias, busca en los datos CSS que elementos estan en esa zona y que propiedades tienen valores sospechosos.
`;
        }

        return `Eres un Ingeniero de QA Senior experto en Regresion Visual y UI/UX. Se te proporcionan TRES imagenes:
1. **Imagen 1 (Figma)**: El wireframe/diseno de referencia de Figma
2. **Imagen 2 (Web)**: Screenshot real de la implementacion web
3. **Imagen 3 (Mapa de Diferencias)**: Resultado de la comparacion pixel-a-pixel. Los pixeles ROJOS marcan las zonas con discrepancias entre Figma y Web.

### CONTEXTO DEL ANALISIS PIXEL-A-PIXEL:
Se ejecuto una comparacion automatica pixel-a-pixel con estos resultados:
- Coincidencia global: ${stats.matchPercentage}%
- Diferencia global: ${stats.mismatchPercentage}% (${stats.mismatchCount.toLocaleString()} de ${stats.totalPixels.toLocaleString()} pixeles)
- Diferencia por region:
${regionSummary}
${cssSummarySection}
### TU TAREA:
Analiza las TRES imagenes y los datos CSS (si se proporcionan) para identificar las diferencias semanticas entre el diseno de Figma y la implementacion web. No te limites a los pixeles; interpreta QUE cambio y POR QUE importa. Usa el mapa de diferencias para localizar zonas problematicas y los datos CSS para identificar la causa exacta (font-family incorrecto, gap faltante, etc.).

**IMPORTANTE**: Debes reportar al menos ${minDifferences} diferencias. Analiza con detalle cada zona roja del mapa de diferencias.

### CATEGORIAS DE DIFERENCIA:
- **color**: Colores diferentes (fondo, texto, bordes)
- **typography**: Fuente, tamano, peso, interlineado diferente
- **spacing**: Padding, margin, gap diferentes
- **layout**: Posicion, alineacion, distribucion de elementos diferente
- **missing-element**: Elemento presente en Figma pero ausente en la web
- **extra-element**: Elemento presente en la web pero no en Figma
- **size**: Tamano de un componente diferente (ancho, alto)
- **alignment**: Alineacion incorrecta (centrado, izquierda, derecha)

### SEVERIDAD:
- **critical**: Diferencia que afecta la funcionalidad o es muy visible para el usuario
- **major**: Diferencia notable que afecta la calidad visual
- **minor**: Diferencia sutil o cosmetica

### RESPUESTA:
Responde UNICAMENTE con un JSON valido con esta estructura:
{
  "differences": [
    {
      "category": "color | typography | spacing | layout | missing-element | extra-element | size | alignment",
      "element": "Nombre descriptivo del elemento afectado (ej: 'Boton primario Enviar')",
      "description": "Descripcion clara de la diferencia encontrada. Si tienes datos CSS, incluye los valores reales (ej: 'font-family actual: Arial, esperado: Roboto')",
      "severity": "critical | major | minor",
      "location": "Ubicacion en la pantalla: top-left, top-center, top-right, center-left, center, center-right, bottom-left, bottom-center, bottom-right"
    }
  ],
  "recommendations": [
    {
      "category": "Colores | Tipografia | Espaciado | Layout | Componentes | Consistencia",
      "title": "Titulo breve de la recomendacion",
      "description": "Descripcion detallada de que corregir y como",
      "priority": "alta | media | baja"
    }
  ]
}`;
    }

    static getRecommendationPrompt(summary: string, failDetails: string, tokenReference: string): string {
        return `Eres un experto en Design Systems, CSS y UI/UX del **Sherpa Design System** (Banco de Bogotá).

Se realizó una auditoría automatizada comparando la implementación web contra los tokens oficiales del design system.

${summary}

### HALLAZGOS CON FALLO (elementos que NO cumplen con tokens):
${failDetails}

### CATÁLOGO COMPLETO DE TOKENS CSS DISPONIBLES:
${tokenReference}

---

### TU TAREA:
Genera recomendaciones **detalladas y accionables** en español. Cada recomendación debe:

1. **Usar nombres exactos de tokens CSS** del catálogo anterior (ej: \`var(--sp-midnight-800)\`, \`var(--sp-spacing-4)\`, \`var(--sp-border-radius-2)\`)
2. **Indicar la propiedad CSS concreta** que debe cambiar en cada componente afectado (ej: "Cambiar \`font-size: 14px\` a \`font-size: var(--sp-font-size-h8)\` (16px) en los labels")
3. **Identificar patrones globales**: si muchos elementos fallan en lo mismo, recomendar una corrección a nivel de clase base o tema global
4. **Sugerir el token más cercano** cuando un valor no coincida exactamente (ej: si un padding es 6px, sugerir \`var(--sp-spacing-1)\` (4px) o \`var(--sp-spacing-2)\` (8px))
5. Considerar **accesibilidad** (contraste de colores, tamaños mínimos de fuente)
6. Priorizar por **impacto visual** y cantidad de elementos afectados

Genera entre 5 y 15 recomendaciones cubriendo todas las categorías donde haya fallos.

Responde con un JSON válido con esta estructura exacta:
{
  "recommendations": [
    {
      "category": "Colores | Tipografía | Espaciado | Bordes | Accesibilidad | Consistencia | Layout",
      "title": "Título breve",
      "description": "Descripción detallada: componentes afectados, valor actual incorrecto → token CSS correcto sugerido (var(--sp-...))",
      "priority": "alta | media | baja"
    }
  ]
}`;
    }
}
