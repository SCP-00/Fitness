# Fuerza frente a una referencia externa — actualización (2026-12-04)

**Encargo:** revisar si desde el informe del 2026-10-20
(`docs/STRENGTH_REFERENCE_RESEARCH_2026-10-20.md`) han aparecido normas publicadas que
permitan comparar la fuerza registrada con una referencia externa **por ejercicio y
protocolo**, estratificada por sexo, peso corporal, edad y **estatura**. Este documento no
implementa ni aprueba nada: cierra la pregunta con evidencia y deja las decisiones al dueño.

Método: búsqueda de fuentes primarias 2024–2026 y lectura directa de cada artículo y su
licencia el 2026-12-04 (URL al final). Se descarta lo que no publica percentiles utilizables o
no permite reutilización.

---

## 1. Dictamen

**La brecha sigue abierta.** No existe una norma poblacional de sentadilla, press banca o peso
muerto que publique percentiles ajustados **a la vez** por sexo, edad, peso corporal y estatura.
Aparecen tres novedades relevantes, ninguna suficiente para pintar un mapa muscular:

| Fuente | Qué aporta | Estratos publicados | Estatura | Licencia |
|---|---|---|---|---|
| van den Hoek et al. 2024, *JSAMS* | Percentiles de fuerza relativa en 809.986 resultados de competición (571.650 M · 238.336 F), 12–96 años | sexo, grupos de edad de la ONU, categoría de peso IPF | **no** | artículo CC BY 4.0 |
| Isenmann et al. 2026, *Scientific Reports* | Modelo de 1RM con z-scores individuales en 393 personas (196 M · 197 F), 16–64 años | sexo, edad, masa corporal, **estatura** y longitudes de brazo/fémur | **sí, como predictor del modelo** | artículo CC BY 4.0; datos solo a solicitud |
| Clark, Latella & van den Hoek 2026, *BMC Sports Sci Med Rehabil* | Valores de referencia en 64.457 M y 10.435 F de Strength Level, 12–79 años | sexo, edad, peso corporal | **no** | **CC BY-NC-ND 4.0**; datos de la plataforma |

La diferencia entre las tres importa:

- **van den Hoek** es una norma descriptiva de **competidores** de powerlifting sin equipo y con
  control antidopaje. No representa a la población general ni a quien entrena en un gimnasio.
- **Isenmann** no es una norma poblacional: es un modelo de regresión en una cohorte pequeña y
  heterogénea (de principiantes a élite). Publica coeficientes y z-scores, permite incorporar la
  estatura, pero sus datos no son de descarga abierta y no ofrece percentiles poblacionales.
- **Clark et al.** son valores de referencia de **usuarios de una plataforma comercial**, con
  e1RM estimado y licencia que prohíbe adaptaciones y uso comercial. No se pueden incrustar.

## 2. Lo que sí se puede sostener

1. **10RM por ejercicio (Piper et al. 2021/2022):** sigue siendo la referencia más defendible
   para un 10RM medido, con coincidencia estricta de ejercicio, equipo, sexo y categoría de
   peso, y solo dentro de su ventana de 18–25 años. No se encontró corrección ni sustitución.
2. **Sentadilla, banca y peso muerto en competición (van den Hoek 2024):** se puede ofrecer como
   lente explícita «referencia de competición», por sexo, edad y categoría de peso, nunca como
   norma de población general. La fuerza es relativa al peso corporal (carga/peso), no un
   porcentaje de activación ni una puntuación corporal.
3. **Prensión:** Tomkinson et al. (2025, 2,4 M adultos, CC BY 4.0) y Grgic et al. (2025, SHARE,
   58.509 adultos de 50+, CC BY 4.0) publican percentiles por sexo y edad y normalización por
   estatura². Nevill et al. (2025, NHANES, 4.816 jóvenes de 6–19) normaliza por
   estatura² × masa^(1/3). Es el **único eje con estatura defendible**, y es un eje propio, no
   un coloreado del mapa muscular.
4. **Isenmann 2026 como comparación exploratoria, no como norma:** si el dueño lo quiere, puede
   mostrarse un z-score calculado con el modelo publicado, declarando que es un modelo de una
   cohorte concreta, que requiere tallar longitudes de brazo/fémur y que no es un percentil
   poblacional. Sin esos datos, no se muestra.

## 3. Lo que no se usa

- **Clark et al. 2026 (Strength Level):** aunque es la referencia más cercana a «gente que
  entrena», su licencia CC BY-NC-ND impide distribuir adaptaciones y el conjunto no es abierto;
  además su muestra son envíos voluntarios de una plataforma, no una muestra probabilística.
  Puede citarse en documentación, no incrustarse en el producto.
- **Extrapolar competición a gimnasio** o **estimar fuerza por músculo a partir de un
  levantamiento**: una marca de banca no mide el tríceps, y el brief prohíbe esa inferencia.
- **Ajustar por estatura sentadilla/banca/peso muerto con un exponente universal:** el propio
  Isenmann modela la relación de forma no lineal y específica por sexo y ejercicio; no hay un
  exponente trasladable.

## 4. Decisión que queda al dueño

1. ¿La lente de fuerza por ejercicio usa **Piper (10RM, 18–25)** y **van den Hoek (competición)**
   como dos referencias separadas, o solo la primera?
2. ¿La **prensión** entra como eje propio del mapa o se queda fuera?
3. ¿Se muestra el **modelo de Isenmann** como comparación exploratoria con su procedencia, o se
   espera a una fuente con percentiles poblacionales?
4. ¿El mapa sigue **sin color por región** hasta tener una referencia por músculo? La evidencia
   actual no permite pintarlo.

Mientras no haya respuesta, el comportamiento correcto es el actual: lentes de `Entrenamiento`
y `Objetivos`, `Condición física` de cuerpo completo, y fuerza por músculo **no implementada**,
con «sin referencia comparable» donde falte fuente.

## 5. Fuentes

- van den Hoek, D. J. et al. (2024). *Normative data for the squat, bench press and deadlift
  exercises in powerlifting: Data from 809,986 competition entries.* JSAMS.
  <https://www.jsams.org/article/S1440-2440(24)00246-9/fulltext> ·
  <https://doi.org/10.1016/j.jsams.2024.07.005>
- Isenmann, E. et al. (2026). *Normalization of muscle strength measures in barbell exercises by
  sex, age, and anthropometry: notes on allometry.* Scientific Reports.
  <https://www.nature.com/articles/s41598-026-60646-z> ·
  <https://doi.org/10.1038/s41598-026-60646-z>
- Clark, M., Latella, C. & van den Hoek, D. (2026). *Reference values for the squat, bench press
  and deadlift in recreationally trained and strength-interested individuals aged 12–79 years.*
  BMC Sports Science, Medicine and Rehabilitation.
  <https://link.springer.com/article/10.1186/s13102-026-02195-6> ·
  <https://doi.org/10.1186/s13102-026-02195-6>
- Tomkinson, G. R. et al. (2025). *International norms for adult handgrip strength.* Journal of
  Sport and Health Science. <https://pmc.ncbi.nlm.nih.gov/articles/PMC11863340/> ·
  <https://doi.org/10.1016/j.jshs.2024.101014>
- Grgic, J. et al. (2025). *Reference values for handgrip strength in Europe.* GeroScience.
  <https://link.springer.com/article/10.1007/s11357-025-01919-9>
- Nevill, A. M. et al. (2025). *How Should Youth Handgrip Strength be Normalized?* Sports
  Medicine. <https://link.springer.com/article/10.1007/s40279-025-02235-0>
- Piper, T. et al. (2021/2022). 10RM en hombres y mujeres.
  <https://journal.iusca.org/index.php/Journal/article/view/40> ·
  <https://journal.iusca.org/index.php/Journal/article/view/138>
- OpenPowerlifting (datos de competición; condiciones propias distintas de la licencia del
  artículo). <https://openpowerlifting.org/>
- NHANES (prensión y antropometría públicas, sin 1RM de gimnasio).
  <https://wwwn.cdc.gov/nchs/nhanes/>

Contexto interno: `docs/STRENGTH_REFERENCE_RESEARCH_2026-10-20.md`,
`docs/BUFFY_IMPLEMENTATION_BRIEF.md`, `ROADMAP.md` (Fase B, mapa de fuerza).
