# OptiGain

Entrenador local para planificar sesiones de fuerza, registrar series y revisar el progreso. El plan tiene en cuenta el equipo, el tiempo disponible y el historial de entrenamiento.

**Estado del repositorio.** Esta revisión conserva el [prototipo web](Training%202.0/) y documenta la interfaz de Windows con datos simulados. Todavía falta incorporar el código de escritorio y Android de la versión 0.7.6, el ejecutable y los originales 3D con sus texturas y esqueletos. Las versiones anteriores de BodyLab y TrainingLab se retiraron de la rama principal. Sus instaladores históricos corresponden a otras aplicaciones.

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

## Ejecutar el prototipo web

Desde la raíz con Node.js 26 instalado, ejecuta lo siguiente y abre [la vista de inicio](http://127.0.0.1:5311/#inicio).

```sh
cd "Training 2.0"
node preview.mjs 5311
```

## Copias de seguridad de Windows

1. Exporta una copia portátil protegida con contraseña desde Historial en la aplicación de Windows. Conserva la contraseña por separado.
2. Descarga [Rescate-OptiGain.ps1](tools/Rescate-OptiGain.ps1) y revisa el código antes de ejecutarlo con PowerShell. El script solo trabaja en el equipo local. Selecciona la exportación portátil al abrirse el selector.
3. La carpeta con fecha en Documentos contiene el ZIP personal y, si existe la carpeta local de desarrollo, un ZIP privado del proyecto. El script verifica cada archivo por SHA-256. El ZIP personal conserva el cifrado de la exportación y no añade otra contraseña. El script no comprueba la contraseña ni restaura datos.
4. Revisa el inventario y guarda aparte los originales que estén fuera del proyecto, en particular texturas externas y archivos de Blender. Guarda ambas copias en otro dispositivo. Comprueba que puedes importar la copia personal en una instalación de prueba antes de borrar el disco.

No subas copias privadas, historiales, credenciales de firma ni exportaciones nutricionales al repositorio público. El script es una ayuda de recuperación pendiente de validación en Windows.
