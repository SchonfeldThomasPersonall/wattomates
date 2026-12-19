# WATTO MATES · tienda web (v1)

Web estática (HTML, CSS y JavaScript, sin instalar nada). Se puede subir tal cual a GitHub + Netlify o a cualquier hosting.

## Qué hay

| Archivo | Para qué |
|---|---|
| `index.html`, `styles.css`, `main.js` | La tienda: catálogo, buscador, carrito y pedido por WhatsApp |
| `admin.html`, `admin.css`, `admin.js` | Panel de Tobías para cargar productos, precios, fotos y stock |
| `data/productos.js` | **El catálogo.** Lo edita el panel. Cualquier dato de productos vive acá |
| `assets/img/` | Logo y fotos de productos (WebP) |
| `_headers` / `.htaccess` | Evitan que los navegadores muestren stock viejo (Netlify / hostings Apache) |

## Cómo compra un cliente

1. Agrega productos al carrito (no puede pedir más unidades que el stock cargado).
2. Completa nombre y forma de entrega.
3. Se abre WhatsApp con el pedido armado (código `WM-…`, detalle y total) hacia el número de ventas.
4. Tobías confirma y le manda el **link de pago**. La web no cobra ni maneja pagos.
5. Tobías descuenta el stock en el panel (botón −) y publica.

## Panel (`/admin.html`)

- **Productos y stock:** precio y stock se cambian directo en la tabla. "Editar" abre la ficha completa (nombre, categoría, descripción, qué incluye, fotos, visible, destacado).
- **Datos de la tienda:** número de WhatsApp de ventas, Instagram, aviso de la barra superior y categorías.
- **Conexión:** se conecta una sola vez al repositorio de GitHub. Después, "Publicar cambios" guarda el catálogo y las fotos en el repo y Netlify actualiza la web sola en 1–2 minutos.
- Sin conexión también funciona: "Descargar catálogo" baja un `productos.js` nuevo para reemplazar a mano en `data/`.
- Los cambios sin publicar quedan guardados en ese navegador por si se cierra la pestaña.

### Clave de GitHub (una sola vez)
GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token.
Acceso solo al repo de la web, permiso **Contents: Read and write**. Se pega en la pestaña Conexión del panel y queda guardada solo en ese navegador.

> Seguridad: el panel es público como página, pero sin esa clave nadie puede cambiar nada. No compartir la clave.

## Para probar en la compu
Abrí `index.html` con doble clic. Para que el panel pueda leer y publicar en GitHub, usalo desde la web ya subida (por ejemplo `https://tu-sitio.netlify.app/admin.html`).

## Pendientes conocidos
- Las cantidades de stock son **de ejemplo** (3 por mate, 10 por yerba, etc.). Hay que cargar las reales desde el panel.
- "Imperial Base de Alpaca" y "Torpedo Rey Clásico" están sin stock y sin precio, como en la web anterior.
