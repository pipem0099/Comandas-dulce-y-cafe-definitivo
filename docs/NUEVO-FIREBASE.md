# Cambiar a un Firebase nuevo (sin computador: solo GitHub y Netlify)

Esta copia ya NO trae la conexión al Firebase anterior. Sin las variables de entorno, la app muestra «Falta configurar la app» (a propósito: así nunca escribe por error en la base vieja).

## Antes de empezar
- Si quieres conservar el menú, las mesas o los datos del Firebase viejo, haz el respaldo desde **Ajustes → Respaldos** en la app vieja y guarda el archivo. Lo que se ve y se escribe en la base nueva empieza vacío.
- Las cuentas de usuario NO se pasan de un Firebase a otro: se crean de nuevo (el primero será el propietario).

## 1. Crear el Firebase nuevo (console.firebase.google.com)
1. **Agregar proyecto** (sin Google Analytics).
2. **Compilación → Authentication → Comenzar → Método de acceso →** activa **Correo electrónico/contraseña**.
3. Authentication → **Configuración → Política de contraseñas:** longitud mínima **10** y actívala.
4. **Authentication → Configuración → Dominios autorizados → Agregar dominio:** el de tu sitio de Netlify (por ejemplo `tu-sitio.netlify.app`, y tu dominio propio si lo tienes). *Sin esto el ingreso falla aunque todo lo demás esté bien.*
5. **Compilación → Realtime Database → Crear base de datos →** región cercana → **Modo bloqueado** (nunca «modo de prueba»).
6. Pestaña **Reglas:** borra todo, pega el contenido completo de `database.rules.json` y pulsa **Publicar**.
7. **Configuración del proyecto (engranaje) → General → Tus apps → `</>`:** registra la app web y copia los 7 valores (`apiKey`, `authDomain`, `databaseURL`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).

## 2. Subir esta copia a GitHub
Crea un repositorio nuevo **privado** y sube el contenido de esta carpeta (en GitHub: *Add file → Upload files*, arrastrando las carpetas y archivos, no el .zip). Puedes también reemplazar el contenido del repositorio actual: lo importante es que no quede el archivo `src/firebase.js` viejo.

## 3. Netlify
1. Site configuration → **Environment variables:** crea estas 7 con los valores del paso 1.7:
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`.
2. (Si usabas «Crear el menú desde una foto») vuelve a crear `ANTHROPIC_API_KEY`.
3. **Deploys → Trigger deploy → Clear cache and deploy site.** Las variables solo se aplican al construir: si las cambias, hay que volver a desplegar.

## 4. Primer ingreso
1. Abre el sitio → **Primer ingreso** → crea la cuenta del propietario (clave de mínimo 10 caracteres).
2. **Ajustes → Equipo y usuarios:** crea las cuentas de cada persona.
3. **Ajustes → Menú y precios** y **Mesas y plano:** carga el menú y las mesas (o restaura el respaldo).

## 5. En cada celular o tablet (importante)
Los aparatos guardan copia local y cambios pendientes del Firebase viejo. Antes de usar la app nueva en cada uno: desinstala el acceso directo / app instalada, borra los datos del sitio (Ajustes del navegador → Datos del sitio) y vuelve a abrir el link. Así no intenta enviar nada viejo a la base nueva.

## 6. Revisión final
- En Realtime Database → Reglas debe verse el contenido de `database.rules.json`, no `".read": true`.
- Entra con un usuario de mesero y confirma que no puede abrir Caja ni Ajustes.
- Haz un pedido de prueba y cóbralo; bórralo después desde Respaldos si quieres empezar limpio.
