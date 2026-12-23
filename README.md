# Check Autos

Inspección de vehículos con usuarios, mapa de daños, informe PDF y panel de administrador. Funciona solo con GitHub: la página está en GitHub Pages y las inspecciones se guardan en un repositorio privado.

## Puesta en marcha (una sola vez)

1. **Crea el repositorio privado** `check-datos` en la cuenta `watrax07`: <https://github.com/new>. Elige **Private** y marca **Add a README file**.
2. **Crea dos llaves** en <https://github.com/settings/personal-access-tokens/new> (fine-grained). En ambas elige **Only select repositories** y, en permisos del repositorio, **Contents: Read and write**.

   | Llave | Repositorios |
   |---|---|
   | Administrador | `check-autos-app` y `check-datos` |
   | Datos | solo `check-datos` |

   Anota la fecha de vencimiento. No las envíes por chat ni las guardes en el repositorio.
3. **Abre la página** publicada. La primera vez pide tu nombre, usuario, contraseña y las dos llaves.
4. En **Usuarios**, crea un usuario para cada técnico y entrégale su contraseña.

## Uso diario

- **Técnico:** crea la inspección, elige el servicio (Básico, VIP, Premium o No especificado), toca en el auto las partes dañadas, completa la revisión y finaliza. Lo que escribe queda en su dispositivo al instante; con **Guardar** se sube y el administrador puede verlo.
- **Administrador:** también crea inspecciones. Ve las de todos, y en **Panel** las estadísticas por fechas, servicio y persona. Puede reabrir o eliminar inspecciones.
- **Cambiar precios, servicios o puntos de revisión:** están al inicio de `js/catalogo.js`.

## Seguridad: qué protege y qué no

- `data/accesos.json` es público, pero nombres y llaves van cifrados con la contraseña de cada persona. Solo se ven los nombres de usuario. Cualquiera puede descargarlo e intentar adivinar contraseñas: **usa las sugeridas o frases largas**.
- Todos los técnicos comparten la llave de datos. La página muestra a cada uno solo lo suyo, pero alguien con conocimientos técnicos y un usuario válido podría extraer la llave y leer o cambiar los datos de otros. Para impedirlo hace falta un servidor.
- **Cuando un técnico se va:** desactívalo, crea dos llaves nuevas, ponlas en **Llaves** y elimina las anteriores en GitHub.
- Lo eliminado desaparece de la página, pero permanece en el historial del repositorio privado.
- Si se olvida la contraseña del único administrador no se puede recuperar. Conviene tener dos administradores.

## Probar en tu PC

`node pruebas/servidor-local.mjs` abre una copia con un GitHub simulado en <http://127.0.0.1:8765>. Llaves de prueba: `admin-local` y `datos-local`. Los datos se borran al cerrarla.
