# OptiGain

Entrenador local para planificar sesiones de fuerza, registrar series y revisar el progreso. El plan tiene en cuenta el equipo, el tiempo disponible y el historial de entrenamiento.

**Estado del repositorio.** [Código de escritorio y motor](OptiGain/) en recuperación parcial. La nueva interfaz de copias está en el código fuente, pendiente de compilación y prueba en Windows. Faltan recursos para reconstruir la aplicación completa, entre ellos los modelos 3D, sus texturas y esqueletos. También quedan pendientes Android y el ejecutable de Windows. El [prototipo web](Training%202.0/) es anterior.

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
