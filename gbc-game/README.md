# Prototipo top-down con PNG a color original

## Ejecutar

Sirve la carpeta `gbc-game` desde un servidor HTTP local y abre `index.html`.
Por ejemplo, desde la raiz del repositorio:

```powershell
python -m http.server 8000 --directory .\gbc-game
```

Luego abre `http://localhost:8000`. El navegador bloquea la carga de los CSV
cuando se abre la pagina directamente con `file://`.

## Editor de cinemáticas

Abre `tools/cinematics/` desde el servidor local para importar JSON o
`cinematics/Cinematicas-Kathy.csv`. El CSV agrupa imágenes y textos en páginas
por nivel; al exportar varios niveles genera `kathy-01-intro.json`, el archivo
que carga el juego. La fila `Efecto` admite `Fade in` y `Fade out` por página.
La preview reutiliza el renderizador del juego, incluidos su fuente, iconos,
encuadre, animación de texto y transiciones.

El mapa, los avisos y los efectos usan directamente los tiles del atlas activo,
sin crear tiles compuestos. El texto se rasteriza bajo demanda desde sus
fuentes. `composite-observations.json` se conserva como archivo histórico, pero
el juego ya no lo lee ni necesita herramientas de generación.

El selector **Escala del juego** permite elegir entre el tamaño automático
(el predeterminado) y las escalas fijas 1:1, 1:2, 1:3 y 1:4. Las escalas fijas
mantienen píxeles enteros y pueden desbordar la ventana si esta es estrecha;
la resolución interna sigue siendo 160 × 144.

## Controles

| Accion | Jugador 1 | Jugador 2 |
|---|---|---|
| Mover | WASD | Flechas |
| Disparar | F | `,` |
| Apuntar / activar especial | Mantener / soltar R | Mantener / soltar `/` |
| Teletransportarse (2 tiles iniciales, ampliable con mejoras) | G | `.` |
| Unirse | Activo al iniciar | Activo en Multiplayer |

Kurt y Skreek hacen un dash de aproximadamente 1 segundo en lugar de teletransportarse.
Durante el dash pueden cambiar de dirección con los controles de movimiento; al
soltarlos, continúan en la última dirección. El dash termina antes si chocan con
un obstáculo. Durante el dash son inmunes al daño y recogen monedas y objetos
que atraviesen.

En Single Player no aparecen los cristales grandes. La campaña tiene un límite
máximo de 9:59 de tiempo de juego; las bonificaciones de reloj no lo superan.
El contador se pausa en menús, tienda, pausa y cinemáticas. Desde que se
completa el nivel 4 aparece la tienda de upgrades antes de la cinemática de
transición, si existe. La opción **Upgrades**
del menú de pausa sigue disponible desde el nivel 1. La habilidad de movimiento
(teletransporte de Kathy y dash de Kurt/Skreek) empieza con 30 segundos de
cooldown; cada mejora lo reduce 5 segundos hasta cero. La mejora Alcance Mov.
aumenta un tile la distancia del teletransporte y del dash por nivel. La ultimate empieza sin
cargas, se recarga cada 59 segundos y almacena hasta nueve usos; los premios de
mana de las cajas dan una carga. La mejora Ultimate Rapida acorta el tiempo de
recarga. La tienda muestra tres tarjetas; Izquierda/Derecha cambia la
selección (abre en la central), A compra y B sale. Usa
`assets/tileset_shop.png` mientras está abierta y restaura el tileset activo al
salir. Las cartas, bordes y controles se montan con tiles extraídos del
mockup; el título y el incremento de cada mejora usan `font_6x6.png`, y el
resto del texto de la tienda usa `font_8x8.png`. El contador visual del HUD muestra la cuenta atrás de campaña, vida,
monedas, nivel y las cargas de
habilidad como `X1`–`X9`, o el tiempo restante de recarga, con la fuente
`font_6x6.png`. El reloj de arena cambia entre siete estados; parpadea una vez
por segundo al quedar un minuto y dos
veces por segundo durante los últimos diez segundos. Los adornos, estados del
reloj e iconos activos se extraen de `assets/Tiles_HUD.PNG`; los glifos tienen
un píxel de separación.

Las mejoras de la tienda se cargan desde `content/upgrades.csv`. Puedes abrirlo en
Excel para cambiar nombres y valores, quitar filas o añadir nuevas filas con
una `key` única y un `Efecto` existente. `value`, `base`, `step` y `max`
controlan el incremento, el coste y el límite de compra; el campo `Personaje`
restringe la mejora al personaje indicado. `Icono` y `Descripcion` son metadatos,
y `Total Upgrade` y `Total cost` solo sirven como referencia. La página también
permite exportar el CSV actual e importar un archivo editado para probarlo durante
la sesión; para conservar esos cambios al reiniciar, sustituye
`content/upgrades.csv` por el archivo editado. Los efectos disponibles son los que
ya implementa el juego; añadir un efecto nuevo requiere programar su comportamiento.
Cadencia admite hasta 4 niveles y los máximos de Recarga y Distancia Teleport son
4 para respetar los límites de sus cálculos. Las claves de Kathy usan el prefijo
`Ka` (por ejemplo, `KaHp`); `Efecto` permanece sin prefijo para identificar el
comportamiento del juego. El nivel y el precio se guardan por `key`, así otros
personajes pueden tener su propia mejora aunque compartan el mismo efecto.

Para abrir un cofre o una puerta, mantente empujándolo en su dirección durante
1,5 segundos. La hoja de la puerta gira junto al marco y deja libre el paso. Si
dejas de empujar o te alejas antes de abrirlos, el progreso se reinicia. La
puerta abierta solo se puede empujar desde la izquierda. Al iniciar el
desplazamiento de la puerta, el personaje avanza un pixel en la direccion del
empuje si no hay una colision que lo impida. Al empujar cofres o cristales,
el personaje mantiene fija la pose de empuje; al empujar puertas, la anima.
Si hay varios cofres al alcance, cada jugador empuja solo el más cercano.

Al bajar un muro, cada fase dura 0,4 segundos y la zona de juego vibra un pixel horizontalmente;
el HUD permanece fijo y la cámara no sigue a los jugadores hasta que termina
la vibración. Después retoma el seguimiento habitual. El efecto es trasladable
a Game Boy con scroll del fondo y desplazamiento equivalente de los sprites,
manteniendo el HUD en la ventana.

Pulsa `P` para pausar. En un mando, Y equivale a SELECT. Se admiten dos
mandos; el primero controla J1 y el segundo J2.
Durante la recarga parpadean alternativamente el personaje y el icono de
recarga.

El juego arranca con una splash screen con cuatro opciones (Arriba/Abajo y A):
**Single Player**, **Multiplayer**, **Raiders** (galería de personajes con ficha
detallada) y **About** (información legal y QR provisional de la versión móvil).
En About, mantén Arriba/Abajo para desplazar el contenido un píxel por frame;
B vuelve al menú. El QR utiliza los verdes de la paleta de Game Boy.
Single Player permite un jugador; Multiplayer requiere que ambos jugadores
confirmen sus personajes antes de comenzar. La pantalla de selección de
personaje usa Izq/Der para elegir, A para confirmar y B para cancelar. La
galería y la selección muestran los seis retratos del diseño; Baba, Maya y
Korin aparecen bloqueados porque todavía no están disponibles para jugar.
Las tarjetas tienen laterales diagonales y ocupan 5 × 5 tiles de 8 × 8 píxeles.
El fondo repite horizontalmente la primera columna de tiles del mockup.

- **Kathy**: bazuca con explosión; especial en área 3x3 con daño continuo.
- **Kurt**: +50 % vida, más lento; ametralladora (15 balas/s con dispersión);
  especial 5x2 con daño x3 instantáneo.
- **Skreek**: +25 % vida, más rápido; espada (5 golpes/s, 2 tiles delante);
  especial: proyectil que atraviesa enemigos y destruye obstáculos a su alcance.

Con una carga de ultimate disponible, mantén R (o Y en un mando) para marcar el
área o trayectoria y suéltalo para activar la habilidad. El marcador y la explosión solo aparecen
en celdas sin colisión y en la mitad libre de los tiles de media colisión parcial;
las mitades bloqueadas, y los tiles de colisión completa, no se marcan. Las
áreas usan sus tiles directamente y reemplazan visualmente el tile de la celda.
Las áreas diagonales se giran y usan el tile diagonal volteado en sus bordes;
los especiales de suelo de Kathy y Kurt atraviesan obstáculos y dañan dentro
de toda el área, también al otro lado. Kathy repite los cuatro tiles de
explosión (157–160 en Tiled), 0,2 segundos cada uno, mientras su área está
activa; Kurt los reproduce una vez. Skreek no muestra explosión al lanzar su
proyectil. Los valores y ritmos de daño de los tres personajes no cambian.

Los proyectiles de la bazuca detonan al acercarse a un enemigo y dañan a otros
dentro del radio de la explosión. La espada, los proyectiles y las explosiones
de bazuca atraviesan las colisiones medias, pero no las totales;
los proyectiles permanecen inmóviles brevemente al impactar.
Kathy usa `assets/disparo_Big.png` para su bazuca; Kurt usa
`assets/disparo_Small.png` para su ametralladora.
Las balas de Kurt impactan con el área visible de los enemigos, sin modificar
sus colisiones de movimiento.
Las abejas atraviesan los tiles de colisión media, pero no los sólidos; los
personajes y enemigos terrestres no pueden atravesar ninguno de los dos.
Empujar un cofre durante 1,5 segundos suma monedas al
inventario y deja monedas recogibles sobre el cofre y en celdas transitables
cercanas. Los enemigos derrotados también pueden soltar monedas: camina sobre
ellas para recogerlas; el total aparece en el HUD. Los enemigos varían
ligeramente su velocidad, vagan cuando están lejos y evitan amontonarse. Al
recibir daño, personajes, enemigos y objetos usan brevemente la paleta
`#7A953A`, `#7A953A`, `#55742A`, `#2A4E19`. Al morir aparece durante 0,2 s
un efecto de 8 × 8 píxeles centrado sobre el enemigo.

Cada punto de aparición tiene sus propias oleadas: la siguiente comienza tras
eliminar a todos los enemigos de ese punto, sin esperar a los demás. Cada punto
tiene una oleada en los niveles 1–2, dos en 3–5, tres en 6–8 y cuatro en
9–11; después se añade otra cada tres niveles. El radio de persecución es 1×
en niveles 1–2, 1,25× en 3–5, 1,5× en 6–8 y 2× desde el 9. Un mapa sin
puntos no genera enemigos. Los puntos normales se reparten el total configurado
en el panel; los personalizados conservan su tipo y cantidad. Los intentos
bloqueados se repiten cuando haya espacio.

Los mapas se barajan independientemente del nivel y usan `tileset_GBC_Urban.png`
durante toda la campaña Single Player. Puertas y bloques están disponibles
desde el principio, pinchos desde el nivel 4 y botones con muros bajables desde
el 7. Desde el 10 se elige aleatoriamente si aparece cada tipo de trampa; al
desactivar un muro también se retira su botón.

Cada nivel contiene uno o dos cofres elegidos al azar, más uno adicional en
los niveles de cristal. Se seleccionan mapas con suficientes ubicaciones y,
en niveles de cristal, con al menos un cristal. Las cajas de mana del mapa no
disminuyen con el nivel; las monedas colocadas en el mapa disminuyen una por
nivel hasta dejar una si había alguna. Cada cofre entrega una moneda directa menos por nivel
(de cinco hasta un mínimo de una) y deja una moneda recogible menos (de hasta
doce hasta un mínimo de una). Los enemigos que pueden soltar moneda pasan de
un 100 % de probabilidad en el nivel 1 a un 10 % menos por nivel, con mínimo
del 10 %. Cuando todos los jugadores activos se quedan sin vida, la partida
termina y se muestran los niveles superados, enemigos derrotados, disparos,
tiempo y recursos. Las estadísticas se acumulan entre niveles; desde la
pantalla final se puede iniciar otra partida o volver al menú principal.

Los cristales grandes del mapa aparecen solo en los niveles 3, 6, 9, etc.
Para extraerlos hay que empujarlos durante 4,5 segundos mientras se sobrevive a
los enemigos existentes; no es obligatorio extraerlos para salir ni modifican
los precios de la tienda. El límite configurado sigue siendo de uno por defecto;
los cristales recogibles de las lucky blocks no cambian.

Las antiguas cajas de mana son **lucky blocks**: se iluminan al recibir daño
y tras tres impactos sueltan
al azar un corazon (+1 vida hasta el maximo), una
moneda, una carga de ultimate, un cristal, un escudo o una llave.
En el primer nivel los premios son equiprobables; en niveles posteriores
la probabilidad de moneda se reduce con el mismo factor que la de los enemigos,
redistribuyendo el resto entre los premios que no son monedas ni mana, para
mantener la probabilidad de premio de ultimate. El escudo protege de enemigos, pinchos y especiales durante 5 segundos;
recoger otro reinicia su duracion. Las llaves y granadas se acumulan pero aun no
tienen efecto. Cada jugador tiene su propio inventario; el HUD muestra vida,
mana, monedas y cristales. En multijugador alterna cada tres segundos entre
jugadores y muestra el número del jugador. Escudo, llaves y granadas no se
muestran en el HUD. Monedas, cristales, llaves y granadas se conservan al
avanzar de nivel. Los iconos de vida, moneda, mana y cristal corresponden a
los numeros de Tiled 153–156 (IDs internos 152–155).

## Archivos activos

- `index.html` carga el motor, los controles, el cargador y los módulos del juego
  hasta `js/main.js`, que contiene el bucle principal.
- `engine/gbc.js` implementa el mini-PPU del Game Boy Color, incluyendo VRAM,
  OAM, paletas, fondo, ventana y límites por línea.
- `js/render.js` convierte los recursos a 2bpp y dibuja tanto el juego como los
  menús. `engine/input.js` traduce teclado y mandos a botones de Game Boy.
- Los PNG se cargan sin aplicar el perfil de color incrustado y sin usar la
  cache HTTP, para conservar los valores RGB del archivo tras cada edicion.
  Al iniciar, el motor convierte los tiles a 2bpp: los fondos usan
  `#7A953A`, `#55742A`, `#2A4E19` y `#0F380F`; los sprites usan tres
  colores opacos y transparencia. El HUD y los
  nuevos iconos y explosiones utilizan el tileset Urban;
  los avisos de cofres y cristales usan directamente sus tiles del atlas, sin
  capas añadidas. El atlas Urban con transparencia solo se usa para extraer
  iconos recogibles como sprites. El escudo, la llave y la granada también se
  extraen del atlas Urban.
  Los enemigos se dibujan desde
  `assets/enemies_run.png`, `assets/enemies_Bee.png` y
  `assets/enemies_Slug_Big.png`.
- Los niveles activos están en `maps/Level0-*` y `maps/Level1-*`. Cada nivel
  puede contener sus capas `Fondo`, `Items` y su archivo `Logic.json`; se
  exportan desde Tiled con `tools/export_all_maps.py`.
- La ciudad multijugador parte de `maps/Level-City.tmx`. Ejecuta
  `python tools/split_city_map.py` después de cada cambio: el generador compara
  un hash del TMX y solo regenera cuando hace falta. Produce nueve mapas de
  32×32 con tres tiles de solape y conserva las zonas `1-2`, `2-3`, etc. como
  transiciones. Durante una transición el mapa nuevo entra deslizándose sobre
  el anterior; la ciudad no aplica las tablas de colisiones hasta que se
  definan en el TMX.
- `tools/convert_splash.py` convierte `assets/Splash_Screen.png` en
  `assets/splash_tiles.png` (191 tiles únicos) y `maps/splash.json` (mapa de tiles);
  borra las opciones originales para dibujar las opciones interactivas con la fuente.
- `assets/QR.png` es el QR provisional mostrado en About; habrá que sustituirlo
  cuando exista el enlace definitivo de la versión móvil.
- `assets/selection Screen.png` y `assets/riders Profile.png` aportan los
  gráficos de la galería, la selección de personaje y las fichas. Los nombres,
  estados, estadísticas y descripciones se dibujan según el personaje elegido.
- Los textos generales usan `assets/font_8x8.png` (ancho proporcional): se componen en un
  buffer propio de 32 tiles en el banco 1 (ids 160-191) y se pintan como tiles.
- La pantalla de mejoras ensambla sus elementos visuales desde
  `assets/tileset_shop.png`, recortado en tiles del mockup. Los pickups urbanos
  se extraen del atlas opaco `assets/tileset_GBC_Urban.png`; se usa clave de
  color solo para recortar el fondo de los sprites.
- Los avisos, las explosiones y los tiles de escenario se dibujan directamente
  desde el atlas opaco activo; un tile de la capa Items reemplaza el tile de
  Fondo en esa celda. Los objetos recogibles se cargan como sprites OAM de 8×8.
  Las monedas caen (1 px mas arriba durante 0,1 s) y salen escalonadas en grupos
  de 1-3.
- Logica en enteros (pensada para portarla a Game Boy): posiciones y velocidades en 8.8
  (256 = 1 px), angulos de 0-255 con tabla de seno y `atan2b`, RNG xorshift de 16 bits
  (`rnd`, `shuffle`), sin `Math.random/hypot/atan2/sin/cos` en el juego. Los
  multiplicadores de `CFG` y de los personajes tambien son 8.8; `fireDelay` son frames entre disparos.
- El hardware no tiene flip diagonal: las celdas del CSV con ese flag se ignoran al cargar.

Los datos de mapa usan los IDs locales exportados desde Tiled: el juego aplica
las banderas de volteo y dibuja cada tile directamente desde el PNG original.
El valor `-1` indica celdas vacias en la capa de items.
El PPU de GBC y el renderizado Canvas dibujan directamente los tiles originales.
