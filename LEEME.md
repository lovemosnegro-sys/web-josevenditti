# Web de José Venditti

- `contenido/`: textos, fechas y fotos. Es lo único que hay que tocar.
- `plantilla/`: el diseño y el panel de edición.
- `construir.mjs`: junta las dos cosas y crea la web en `dist/`.

## Publicarla con panel de edición
1. Sube esta carpeta a un repositorio de GitHub. Es público porque Netlify solo admite un colaborador en los privados: no subas aquí nada que aún no se pueda ver.
2. En Netlify, dentro del proyecto que ya existe, enlaza el repositorio (Link repository). No crees un proyecto nuevo: el dominio está en ese. La configuración ya viene puesta en `netlify.toml`.
3. Abre `tu-web/admin`, pulsa "Sign In Using Access Token" y pega un token de GitHub con permiso "Contents: Read and write" para ese repositorio.
4. "Guardar" solo guarda. Para que se vea en la web hay que elegir guardar y publicar.

## Crearla en un ordenador
Con Node 20 o superior: `npm install` y `npm run build`.

## Archivos para descargar (PDF)
Van en `contenido/archivos/` y se enlazan como `/archivos/nombre.pdf`.

## Comprobar qué versión está publicada
`https://josevenditti.com/version.txt` muestra el identificador del último cambio publicado.
