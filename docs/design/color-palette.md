# Pi Shoreline drawing palette

Single source of truth for diagram and illustration colors, following the
Excalidraw diagram skill's semantic-color method. Swap values here and every
drawing follows the brand.

| Semantic purpose | Fill | Stroke | Used for |
|---|---|---|---|
| Primary / neutral | `#dbeafe` | `#1e3a5f` | Shore structure, dividers, connectors |
| Start / trigger | `#fed7aa` | `#c2410c` | The sender's bottle leaving the shore |
| End / success | `#a7f3d0` | `#047857` | The returned, replied bottle |
| Evidence artifact | `#1e293b` | `#22c55e` | Real endpoint or payload labels |
| Decision / pending | `#fef3c7` | `#b45309` | Pending-open state |
| Error | `#fecaca` | `#b91c1c` | Retryable failure state |

## Text hierarchy

| Level | Color |
|---|---|
| Title | `#1e40af` |
| Subtitle | `#3b82f6` |
| Body / detail | `#64748b` |
| On light fill | `#374151` |
| On dark evidence fill | `#ffffff` |

## Rules

- Every shape pairs a light semantic fill with its darker stroke.
- Text uses hierarchy color, not a new container.
- A visual element earns its shape: bottles are bottles, the return is an arc,
  pending is a marker dot — never a uniform card grid.
- Drawings are checked by rendering them in the browser and inspecting layout.
