# Harman Kardon AVR

Controla los receptores de red Harman Kardon (AVR 151S, 161S, 171S, 370, 1510,
1610, 3700… y algunos sistemas BDS) en su red local, con las órdenes de la
aplicación **HK Remote**: encendido, volumen, silencio, fuente y todas las
teclas del mando. Sin cuenta ni nube.

**Desarrollada sin el hardware: se agradecen comentarios.** El protocolo viene
de la comunidad (la integración de Home Assistant y las bibliotecas en las que
se basa); se probó con un simulador fiel, no con un receptor real.

## Qué obtiene

Un dispositivo por receptor, en la pestaña **Descubrimiento**:

- **Encendido**: enciende o apaga el receptor;
- **Bajar volumen** y **Subir volumen**: un paso en la pantalla del receptor
  por pulsación;
- **Silencio (alternar)**: silencia o restablece el sonido;
- **Fuente**: la lista de la configuración.

El receptor **no responde a ninguna de estas órdenes**: Gladys no puede leer
su encendido, volumen, silencio ni fuente. Encendido y fuente muestran **la
última orden enviada desde Gladys**, no lo que hace el receptor (un cambio
hecho con el mando no se ve). El volumen no tiene valor, solo botones de subir
y bajar. Un receptor que sale de la red (la mayoría en reposo, tras unos
minutos con algunos firmwares) se muestra apagado.

## Configuración

1. Fije la dirección IP de cada receptor en su router. La dirección es la
   identidad del dispositivo en Gladys: una nueva dirección crea un nuevo
   dispositivo.
2. **Direcciones IP de los receptores**: separadas por comas, p. ej.
   `192.168.1.50, 192.168.1.51`. Añada `:puerto` si el puerto no es 10025.
3. **Fuentes**: los nombres exactos que muestra el receptor en pantalla
   (`Cable Sat`, `Disc`, `Source A`…), separados por comas. Un dispositivo ya
   añadido sigue un cambio de la lista (Gladys 5.2 o posterior; en 5.1, elimine
   el dispositivo y añádalo de nuevo).
4. **Comprobación de red**: frecuencia con la que Gladys comprueba que cada
   receptor acepta una conexión (cada minuto por defecto).
5. **Idioma de los nombres de las funciones**: se usa al añadir un
   dispositivo.

## Acciones

**Probar la conexión** prueba cada receptor e indica cuántos aceptan la
conexión. En rojo cuando ninguno la acepta.

## Escenas

- Disparador **Harman Kardon: sale o vuelve a la red**: el receptor dejó de
  aceptar conexiones (dos comprobaciones fallidas seguidas) o vuelve a
  aceptarlas. Filtros opcionales: el receptor y el evento. Variables: el evento
  (`lost` o `restored`) y el nombre del receptor.
- Acción **Harman Kardon: pulsar una tecla del mando**: una tecla de la
  aplicación HK Remote (encendido, volumen, silencio, temporizador de apagado,
  reproducir/pausa, anterior/siguiente, navegación por los menús, inicio,
  info, opciones), de 1 a 20 pulsaciones. Para bajar el volumen cinco pasos:
  **Volumen −**, cinco pulsaciones.
- Acción **Harman Kardon: elegir una fuente**: una fuente por su nombre, el de
  la lista (sin importar mayúsculas) o cualquier otro nombre que muestre el
  receptor. **Encender primero** envía el encendido, espera 5 segundos y luego
  la fuente.

Una acción fallida (receptor fuera de la red, tecla desconocida) se muestra en
rojo y se registra; la escena continúa.

## Panel de control

El widget **Mando Harman Kardon** indica si el receptor está en la red, las
últimas órdenes de encendido y de fuente, y cuatro botones: encendido, bajar
volumen, subir volumen, silencio. Ajustes: el número de pulsaciones por botón
de volumen (1, 2, 3 o 5) y los bloques que se ocultan.

## Límites

- No se relee nada: ni encendido real, ni valor del volumen, ni estado del
  silencio, ni fuente actual.
- Solo la zona principal (la zona 2 no se ofrece).
- Algunos receptores cierran su servidor de red en reposo, o unos minutos
  después de apagarse: entonces Gladys ya no puede encenderlos (un puente
  HDMI-CEC o infrarrojo sí). Los firmwares con reposo de red lo conservan.
- La tecla de temporizador inicia o alarga el temporizador de apagado del
  receptor; su comportamiento depende del modelo.
- Los nombres de las fuentes deben coincidir exactamente con el receptor; la
  lista por defecto es la de las bibliotecas de la comunidad.

## Solución de problemas

- **El receptor no acepta la conexión**: compruebe su dirección, que esté
  encendido y que la aplicación HK Remote lo controle. Algunos modelos deben
  haberse encendido una vez con el mando o el botón frontal desde el último
  corte de corriente.
- **Una fuente no hace nada**: el nombre difiere del que muestra el receptor;
  corríjalo en **Fuentes**.
- **Registros**: ajuste `LOG_LEVEL=debug` para ver cada orden y las escasas
  respuestas del receptor.
