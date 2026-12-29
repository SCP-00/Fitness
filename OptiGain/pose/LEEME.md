# Comparar una repetición en Windows

1. Extrae la carpeta en un lugar con permiso de escritura. Para marcar puntos a mano basta con abrir OptiGain-Postura.html en un navegador de escritorio. Puedes generar el visor desde el proyecto con `node scripts/portable-studio.mjs OptiGain-Postura.html`.
2. Para probar la detección automática instala Python 3.11 x64 con el lanzador py. Abre Analizar.cmd. El primer arranque necesita internet para instalar las dependencias en .venv y descargar el modelo de Google. Después el análisis funciona en tu equipo.
3. Selecciona un vídeo corto con una sola persona visible, cámara fija y la articulación de interés en el plano de la imagen. Máximo 5 minutos y 256 MiB. El programa guarda un archivo de coordenadas con el sufijo .pose.json junto al vídeo. Evita carpetas sincronizadas si quieres que se mantenga local. Si ya existe, conserva la copia anterior con otro nombre.
4. Abre el visor, elige el ejercicio y pulsa **Comparar mi vídeo**. Abre el mismo vídeo y ajusta inicio, fin y giro. En **Detección de postura** pulsa **Cargar trayectoria** y selecciona el .pose.json. El visor comprueba que corresponda al archivo original. Una copia recortada o recomprimida necesita otra trayectoria.
5. Selecciona lado y articulación, gira la figura hasta igualar la vista y mueve el deslizador 3D. Comprueba las marcas antes de confirmar cada muestra. Si los puntos no coinciden, vuelve a marcar a mano.

Las diferencias son ángulos proyectados en 2D. Una diferencia por sí sola no indica un error técnico. El archivo de coordenadas es privado. Eliminarlo no afecta a tu historial.
