# Crucero Black 4040 — Experiencia 3D Web (Lista para GitHub Pages)

Sitio estático **100% optimizado** para **GitHub Pages**, celulares y escritorio, con rutas relativas (`./`) para funcionar en cualquier repositorio, subruta o dominio propio sin configuración extra.

## Qué incluye esta carpeta

- `index.html`, `assets/` — Aplicación compilada, minificada y dividida en chunks (`react`, `three`, `r3f`, `gsap`, `icons`).
- `models/crucero_black.glb` — Modelo 3D comprimido con **Meshopt + texturas WebP** (**2,58 MB → 751 KB**, −71% de descarga y 4× menos memoria GPU en celulares, manteniendo el 100% de los nodos y materiales).
- `images/cole-640.webp`, `images/cole-1024.webp`, `images/cole-800.png` — Colectivo recortado y optimizado desde `cole.png` (**5,95 MB → 22–38 KB**, −99,4%) para la pantalla de carga progresiva real.
- `images/logo-128.webp`, `images/logo-256.webp`, `images/logo-128.png` — Logo oficial optimizado desde `logo.png` (**184 KB → 5–12 KB**).
- `images/og-preview.jpg` — Tarjeta de vista previa para compartir por WhatsApp / redes sociales.
- `icons/`, `favicon.ico`, `manifest.webmanifest` — Íconos de pestaña y soporte PWA ("Agregar a pantalla de inicio").
- `.nojekyll` — Evita que GitHub Pages ignore carpetas internas.
- `source/` — Código fuente editable (React 19 + TypeScript + Vite + Three.js + Tailwind CSS v4).

## Cómo publicar en GitHub Pages en 2 minutos

### Opción A — Directa (sin compilar nada)
1. Creá un repositorio nuevo en GitHub (ej. `crucero-black-3d`).
2. Subí el contenido de esta carpeta `web/` a la rama `main` (puede excluirse `source/` si querés un repo aún más liviano).
3. En GitHub andá a **Settings → Pages**.
4. En **Build and deployment**, elegí **Deploy from a branch** → rama `main` → carpeta `/ (root)` → **Save**.
5. En ~1 minuto tu web estará online en `https://TU-USUARIO.github.io/TU-REPO/`.

### Opción B — Si querés editar el código fuente
```bash
cd source
npm install
npm run dev      # Servidor local de desarrollo
npm run build    # Compila y actualiza automáticamente ../index.html y ../assets/
```

## Probar localmente antes de subir
```bash
cd web
python -m http.server 8080
```
Luego abrí `http://localhost:8080` en tu navegador o desde el celular en la misma red Wi-Fi.

## Optimizaciones aplicadas para celulares
- **Carga real por bytes**: la pantalla de carga muestra el colectivo (`cole`) avanzando de 0% a 100% según la descarga real de `crucero_black.glb`, decodificación Meshopt y primer cuadro WebGL.
- **Perfil dinámico según GPU/dispositivo**: ajusta automáticamente DPR, resolución de texturas procedurales (asfalto, banquina, pasto), anisotropía, cantidad de árboles/arbustos/estrellas y mapas de sombra.
- **Interfaz móvil adaptativa**: barra de navegación compacta para pantallas desde 320 px, safe-areas para notch, mapa de butacas en cajón deslizable y panel de detalle inferior para no tapar la vista 360°.
- **Ahorro de batería**: pausa el render 3D automáticamente cuando la pestaña queda en segundo plano.
- **Touch 360°**: soporte de arrastre con un dedo y pellizco (*pinch-to-zoom*) dentro de las butacas.
