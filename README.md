# Ofertix

Página de promociones con códigos de descuento. Los visitantes ven las ofertas, copian el código y van a la promoción. También pueden enviar ofertas, que el equipo revisa antes de publicar. El equipo trabaja desde un panel privado en `/admin`, con roles, registro de actividad y verificación en dos pasos.

Todo se guarda en una base de datos en Supabase, así que funciona igual desde cualquier celular o computador, y los cambios aparecen en vivo.

## Qué hay en este repositorio

| Archivo | Para qué sirve |
| --- | --- |
| `index.html`, `js/store.js` | La tienda pública |
| `admin.html`, `js/admin.js` | El panel del equipo, en `/admin` |
| `js/common.js`, `css/site.css` | Piezas compartidas y diseño |
| `js/config.js` | **Aquí van la URL y la clave publishable de tu Supabase** |
| `supabase/schema.sql` | Tablas, permisos por rol, registro de actividad e imágenes |
| `supabase/social.sql` | Me gusta, comentarios, votos de "¿funcionó?" y clics. Ya viene dentro de `schema.sql`; córrelo solo si tu base se creó antes de esta función |
| `supabase/usuarios.sql` | Crear usuarios desde el panel (correo, contraseña y rol). Ya viene dentro de `schema.sql`; córrelo solo si tu base ya existía |
| `supabase/precios.sql` | Mostrar los precios en pesos colombianos (tasa del día o fija). Ya viene dentro de `schema.sql`; córrelo solo si tu base ya existía |
| `supabase/flyers.sql` | Flyers que rotan en la portada, manejables desde el panel. Ya viene dentro de `schema.sql`; córrelo solo si tu base ya existía |
| `supabase/tiendas.sql` | Campo "Tienda" en cada promoción. Ya viene dentro de `schema.sql`; córrelo solo si tu base ya existía |
| `supabase/descripcion.sql` | Descripciones de hasta 2000 caracteres. Ya viene dentro de `schema.sql`; córrelo solo si tu base ya existía |
| `supabase/envio.sql` | Tipo de envío (gratis con Prime, gratis, con costo). Ya viene dentro de `schema.sql`; córrelo solo si tu base ya existía |
| `supabase/codigo-historias.sql` | Descuento del código (precio final) y registro de historias compartidas. Ya viene dentro de `schema.sql`; córrelo solo si tu base ya existía |
| `supabase/categorias.sql` | Categorías nuevas (cuidado capilar, facial, manos, maquillaje, mascotas y más). Ya viene dentro de `schema.sql`; córrelo solo si tu base ya existía |
| `supabase/imagen.sql` | Permite que los visitantes envíen la imagen por link. Ya viene dentro de `schema.sql`; córrelo solo si tu base ya existía |
| `_headers`, `robots.txt`, `.nojekyll` | Seguridad del navegador, que Google no indexe el panel y que GitHub Pages publique todo tal cual |

No hay que compilar nada: son archivos estáticos.

## Puesta en marcha (unos 20 minutos)

### 1. Crear la base de datos en Supabase

1. Entra a [supabase.com](https://supabase.com), crea una cuenta gratis y luego un proyecto nuevo. Elige la región más cercana, por ejemplo *East US*, y guarda la contraseña de la base de datos en un lugar seguro.
2. Abre `supabase/schema.sql` en GitHub, toca **Raw** y copia todo.
3. **Antes de correrlo**, busca la última línea, `CAMBIA-ESTO@tucorreo.com`, y cámbiala por **tu correo**. Solo ese correo podrá crear la cuenta del dueño.
4. En Supabase ve a **SQL Editor > New query**, pega todo y toca **Run**. Debe decir *Success*.

### 2. Configurar el inicio de sesión

En Supabase, ve a **Authentication**:

1. **URL Configuration**: en *Site URL* pon la dirección de tu página, por ejemplo `https://ofertix.pages.dev` o tu dominio. En *Redirect URLs* agrega `https://TU-DIRECCION/admin`.
2. **Sign In / Providers > Email**: deja activo *Confirm email*.
3. **Multi-Factor**: activa *TOTP (App Authenticator)*.
4. Opcional: en **Emails > SMTP Settings** conecta un proveedor de correo propio. El correo incluido en Supabase solo envía unos pocos mensajes por hora, que alcanzan para un equipo pequeño.

### 3. Conectar la página con la base de datos

1. En Supabase ve a **Project Settings > API Keys** y copia la **URL del proyecto** y la **Publishable key**.
2. En GitHub abre `js/config.js`, toca el lápiz para editarlo, pega los dos valores y guarda con **Commit changes**.

La clave publishable es pública por diseño: lo que protege los datos son las reglas de `schema.sql`. **Nunca** pegues la clave *secret* ni la *service_role*.

### 4. Publicar la página en Cloudflare Pages

1. Entra a [dash.cloudflare.com](https://dash.cloudflare.com) y crea una cuenta gratis.
2. Ve a **Workers & Pages > Create > Pages > Connect to Git** y elige este repositorio.
3. En la configuración: *Framework preset* **None**, *Build command* vacío y *Build output directory* `/`.
4. Toca **Save and Deploy**. En un minuto tendrás una dirección como `https://ofertix.pages.dev`.
5. Para usar tu dominio: **Custom domains > Set up a custom domain**. Después vuelve al paso 2 y actualiza las direcciones en Supabase.

Desde ese momento, cada cambio que se guarde en la rama `main` se publica solo.

**¿Ya la publicaste con GitHub Pages?** También funciona. Tu dirección es `https://gervipex.github.io/AmazonSales/` y el panel queda en `https://gervipex.github.io/AmazonSales/admin`. Usa esas direcciones en el paso 2. Ten en cuenta que GitHub Pages ignora el archivo `_headers`, así que pierdes esas protecciones extra del navegador. Por eso Cloudflare Pages sigue siendo la opción recomendada.

Mientras no conectes Supabase, la tienda funciona en **modo demostración**: muestra promociones de ejemplo y una franja amarilla arriba avisándolo.

### 5. Crear tu cuenta de dueño

1. Abre `https://TU-DIRECCION/admin`, toca **Tengo una invitación: crear cuenta** y regístrate con el correo que pusiste en el paso 1.
2. Confirma el correo que te llega y entra.
3. Ve a **Mi cuenta** y activa la **verificación en dos pasos**.
4. En **Ajustes** pon tu ID de afiliado de Amazon cuando lo tengas.

### 6. Agregar al equipo

En **Equipo > Invitar a alguien** escribe su nombre, correo y rol. Luego dile que entre a `/admin`, toque **Tengo una invitación: crear cuenta** y se registre con ese mismo correo. Si alguien se registra sin invitación, su cuenta no tiene acceso a nada.

| Rol | Qué puede hacer |
| --- | --- |
| Dueño | Todo. No se puede quitar ni cambiar de rol. |
| Administrador | Todo, incluido invitar o quitar gente y cambiar los ajustes |
| Editor | Revisar, publicar, editar y borrar promociones |

## Seguridad

- Los permisos los aplica la base de datos con *Row Level Security*, no el navegador. Un visitante solo puede leer lo publicado y enviar promociones a revisión.
- Si alguien activó la verificación en dos pasos, la base de datos no le da permisos hasta que use el código.
- Cada acción del equipo y cada envío quedan en **Actividad**, y nadie los puede borrar desde el panel.
- El formulario público tiene una trampa para robots y un límite de 20 envíos cada 10 minutos.
- `/admin` no aparece en ninguna parte de la tienda y no se indexa en buscadores.

## Reglas de Amazon Afiliados

- Los precios escritos a mano no se deben mostrar. Por eso **Mostrar precios** viene apagado en Ajustes. Enciéndelo solo cuando los precios vengan de la API de Amazon.
- Tu ID de afiliado se agrega solo a los links de Amazon, sin acortarlos ni ocultar el destino.
- Las promociones vencidas se ocultan solas.
- El aviso de comisión de afiliado está en el pie de página.

Consulta las [políticas del programa](https://affiliate-program.amazon.com/help/operating/policies) antes de publicar.

## Costos

Al empezar, Supabase, Cloudflare Pages y GitHub son gratis, y solo pagas el dominio. Supabase pausa los proyectos gratis tras una semana sin uso. Si eso te preocupa o el sitio crece, su plan Pro cuesta US$25 al mes.
