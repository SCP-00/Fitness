# OptiGain

Entrenador local para planificar sesiones de fuerza, registrar series y revisar el progreso. El plan tiene en cuenta el equipo, el tiempo disponible y el historial de entrenamiento.

**Estado del repositorio.** [Código de escritorio y motor](OptiGain/) en recuperación parcial. El instalador de Windows se arma con `scripts/package-windows.ps1` y queda en `OptiGain/OptiGainSetup.exe`; instala OptiGain en el perfil del usuario y crea accesos directos. El instalador no se versiona. El visor 3D usa Three.js y GLTFLoader 0.180.0 (MIT). La compilación reconstruye los modelos detallados con texturas desde partes verificadas por SHA-256 y conserva las figuras ligeras. Android queda pendiente.

El [flujo de Windows](https://github.com/SCP-00/Fitness/actions/workflows/windows.yml) está configurado para generar un paquete de prueba sin firma tras superar las comprobaciones. Comprueba el resultado del commit antes de descargarlo.

## iPhone y registro de esfuerzo

El [piloto SwiftUI](OptiGain/ios/README.md) recibe un plan cifrado .ogplan desde Agenda y devuelve una sesión .rbs que se revisa en el PC. Su compilación para simulador y la interoperabilidad se comprueban mediante el [flujo de iOS](https://github.com/SCP-00/Fitness/actions/workflows/ios.yml). Aún requiere validación en hardware real.

En el registro de cada serie efectiva puedes indicar qué te limitó. Si en gemelos con mancuernas marcaste el agarre, el entrenador permite comparar la alternativa unilateral con apoyo. Una limitación de agarre puede frenar una subida de carga. Por sí sola no sustituye el ejercicio.

Consulta [cómo se comprueban las predicciones y las animaciones](docs/calidad.md) y los límites de estas pruebas.

## Estudio de técnica

Para probar la [detección opcional de postura en Windows](OptiGain/pose/LEEME.md), procesa una grabación local y carga el archivo .pose.json en el visor. El marcado manual funciona sin instalar Python.

54 ejercicios y cuatro variantes de estudio. En Hoy y Entrenar, el entrenador sugiere comparaciones de técnica para dominadas y gemelos según las series efectivas recientes en ese lugar, el equipo y la recuperación. La comparación visual no altera el historial. En hipertrofia, si la sesión aún no ha empezado, el planificador puede pasar de gemelos con mancuernas a talones a una pierna cuando el motor confirma el límite del equipo y dos días de trabajo comparables lo respaldan. Respeta la elección manual, exige que la variante esté disponible y pide otra prescripción completa al motor. Rechaza cambios de otros ejercicios o un aumento en el número de series de gemelos. No transfiere el peso de las mancuernas.

El visor permite comparar una repetición con vídeo local, seguir tres puntos en 2D y confirmar muestras para comparar ángulos. Entrenar permite conectar un sensor de pulso Bluetooth en navegadores compatibles. El formulario de Salud puede vigilar un archivo elegido en navegadores compatibles. Consulta las [referencias de técnica](docs/tecnica.md) y la [guía de integración de salud](docs/integraciones-salud.md). Las comprobaciones geométricas y las imágenes de referencia no sustituyen una evaluación profesional. Antes de redistribuir los recursos artísticos, comprueba sus licencias por separado.

Desde OptiGain con Node 24 y las dependencias instaladas, genera el visor sin conexión y, opcionalmente, los proyectos de Blender 4.3 con 21 clips por figura.

```sh
node scripts/restore-rigs.mjs
npm run build
node scripts/health-test.mjs --form-only
node scripts/rig.test.mjs
node --experimental-strip-types --test scripts/intervals.test.mjs scripts/health-archive.test.mjs
node scripts/portable-studio.mjs OptiGain-Estudio.html
node scripts/bake-motions.mjs motion-build
blender -b --factory-startup --python-exit-code 1 -P scripts/studio-blender.py -- motion-build
```

Referencias de diseño y herramientas consultadas, sin dependencia de sus servicios o modelos externos, [TalkToFit](https://github.com/cihataykas/talktofit-3d-exercises) y [OpenAI](https://openai.com/es-ES/index/next-generation-game-development/).

La interfaz sustituye los retratos que falten por la figura muscular en las tarjetas y por el arte de discos en la portada, así que se puede usar sin esos recursos.

## Estructura

| Ruta | Qué es |
|---|---|
| `OptiGain/` | Código fuente: interfaz TypeScript (`ui/`), motor Rust (`engine/`), capa Tauri (`native/`) y scripts de compilación y empaquetado (`scripts/`). |
| `docs/optigain/` | Capturas de prueba de las versiones 0.7.5 y 0.7.6. |
| `tools/` | Herramientas locales: `OptiGain-ZIP.html` para abrir copias portátiles `.fbb` y `Rescate-OptiGain.ps1` para rescatar archivos antes de formatear. |

## Compilar y probar

Requisitos:

- Node.js 20 o superior, o Bun 1.2 o superior. La compilación de la interfaz se verificó con Bun 1.4.2.
- Rust estable (edición 2024) con Visual Studio Build Tools (MSVC) para el motor y la aplicación de escritorio.
- WebView2 para ejecutar la aplicación de escritorio.

```sh
cd OptiGain
npm install            # instala TypeScript, Playwright y Prettier
npm run build          # compila ui/*.ts a dist/ y copia los recursos
npm run preview        # sirve la interfaz en http://127.0.0.1:4176/
npm test               # pruebas unitarias, empaquetado, motor y navegador
```

`scripts/test.mjs` ejecuta las pruebas disponibles y omite con un aviso las que piden herramientas ausentes (por ejemplo, las del navegador necesitan `target/debug/planner`, que se genera con `cargo build -p training-engine --bin planner`). Con Bun: `bun install`, `bun scripts/test.mjs`.

Las pruebas de navegador usan Chrome o Edge instalados. También puedes indicar otro navegador con la variable `CHROME_PATH`.

Para la aplicación de escritorio: `npm run desktop` (requiere Rust y MSVC). El instalador se arma con `scripts/package-windows.ps1`; acepta Node.js o Bun.

En Diario de recuperación, **Importar de Apple Salud** acepta directamente el ZIP original de Salud o su `export.xml`/`exportar.xml`. Omite lecturas repetidas y pide elegir una fuente cuando hay varios dispositivos para el mismo indicador.

## Copia portátil antes de formatear

1. En la versión 0.7.6 usa **Historial → Gestionar copias → Descargar copia cifrada**. Guarda la contraseña por separado. Busca `OptiGain-*.fbb` en Windows.
2. Descarga [OptiGain-ZIP.html](tools/OptiGain-ZIP.html) con **Download raw file** y abre el archivo local en Edge o Chrome. Selecciona el FBB e introduce la contraseña localmente. Revisa los totales y guarda el ZIP.
3. Conserva el ZIP fuera del equipo. Vuelve a descargarlo y compruébalo con la herramienta. Para restaurar en 0.7.6, extrae el FBB y usa **Verificar y previsualizar** antes de restaurar. El ZIP contiene un único FBB cifrado. Los puntos locales dependen de la cuenta de Windows.

Nunca subas las copias personales ni las contraseñas al repositorio.

## Una sesión en OptiGain

![Inicio con entrenamiento de torso](docs/optigain/start075.png)

| Planificar el mes | Registrar una serie |
|---|---|
| ![Calendario mensual](docs/optigain/month.png) | ![Modo rápido](docs/optigain/focus075.png) |
| **Descanso y avisos de sonido** | **Rendimiento y objetivos** |
| ![Pausa en dominadas](docs/optigain/signals076.png) | ![Comparación de repeticiones](docs/optigain/gain075.png) |

### Participación muscular

El gráfico separa las series principales del trabajo de apoyo y estabilización. Las barras cuentan participaciones por zona. La reserva de repeticiones corresponde al ejercicio completo.

![Participación de antebrazos, abdomen y otros músculos](docs/optigain/grip076.png)

Capturas de prueba de las versiones 0.7.5 y 0.7.6. El rendimiento y las pausas del calendario son referencias de entrenamiento, sin valor diagnóstico.

## Copias de seguridad de Windows

1. Exporta una copia portátil protegida con contraseña desde Historial en la aplicación de Windows. Conserva la contraseña por separado.
2. Descarga [Rescate-OptiGain.ps1](tools/Rescate-OptiGain.ps1) y revisa el código antes de ejecutarlo con PowerShell. El script solo trabaja en el equipo local. Selecciona la exportación portátil al abrirse el selector.
3. La carpeta con fecha en Documentos contiene el ZIP personal y, si existe la carpeta local de desarrollo, un ZIP privado del proyecto. El script verifica cada archivo por SHA-256. El ZIP personal conserva el cifrado de la exportación y no añade otra contraseña. El script no comprueba la contraseña ni restaura datos.
4. Revisa el inventario y guarda aparte los originales que estén fuera del proyecto, en particular texturas externas y archivos de Blender. Guarda ambas copias en otro dispositivo. Comprueba que puedes importar la copia personal en una instalación de prueba antes de borrar el disco.

No subas copias privadas, historiales, credenciales de firma ni exportaciones nutricionales al repositorio público. El script es una ayuda de recuperación pendiente de validación en Windows.
