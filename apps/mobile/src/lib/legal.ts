/** Bloques de texto legal. `**texto**` se muestra en negrilla. */
export type LegalBlock =
  | { type: 'p'; text: string }
  | { type: 'h'; text: string }
  | { type: 'li'; text: string; level?: 1 | 2 };

export interface LegalSection {
  /** Destino de enlaces directos (`/account/legal?section=`). */
  id?: 'terms' | 'privacy';
  title: string;
  blocks: LegalBlock[];
}

export const LEGAL_LAST_UPDATED = '7 de diciembre de 2026';

export const LEGAL_COMPANY = {
  name: 'Logix Group S.A.S',
  email: 'contacto@logixgroup.co',
};

export const LEGAL_INTRO =
  'En esta sección encontrarás los términos, políticas y avisos legales que rigen el uso de la aplicación, el sitio web y los servicios ofrecidos por **Facilito**. Al registrarte o solicitar un servicio a través de nuestra plataforma, aceptas cumplir con las condiciones aquí descritas.';

export const LEGAL_SECTIONS: LegalSection[] = [
  {
    id: 'terms',
    title: '1. Términos de Uso de la Plataforma',
    blocks: [
      {
        type: 'p',
        text: '**Naturaleza del servicio.** Facilito es una plataforma tecnológica que conecta a usuarios con conductores independientes para la prestación de **servicios de transporte individual de pasajeros y realización de favores (mandados, compras y entregas) exclusivamente en motocicleta**.',
      },
      { type: 'h', text: 'Requisitos de elegibilidad' },
      {
        type: 'li',
        text: 'Debes ser mayor de 18 años y contar con capacidad legal para contratar.',
      },
      {
        type: 'li',
        text: 'La información proporcionada en tu perfil (nombre completo, correo electrónico, teléfono y direcciones) debe ser veraz y mantenerse actualizada.',
      },
      {
        type: 'li',
        text: 'Eres responsable de toda la actividad que ocurra desde tu cuenta y de mantener la confidencialidad de tus credenciales de acceso.',
      },
      {
        type: 'p',
        text: '**Uso aceptable.** Queda estrictamente prohibido utilizar la plataforma para fines ilícitos, fraudulentos, acosar a conductores u otros usuarios, o manipular el funcionamiento del software o las tarifas del servicio.',
      },
    ],
  },
  {
    title: '2. Condiciones del Servicio en Motocicleta',
    blocks: [
      {
        type: 'p',
        text: 'Dado que todos los servicios de Facilito se prestan **únicamente en moto**, aplican las siguientes condiciones operativas y de seguridad:',
      },
      { type: 'h', text: 'Transporte de pasajeros en moto' },
      {
        type: 'li',
        text: '**Capacidad máxima:** Solo se permite **un (1) pasajero por viaje**.',
      },
      {
        type: 'li',
        text: '**Seguridad obligatoria:** El uso del casco de seguridad abrochado es obligatorio durante todo el trayecto, así como cualquier otro elemento exigido por la normativa de tránsito local. El conductor podrá rechazar el viaje si el pasajero se niega a cumplir con estas normas o se encuentra en estado que comprometa la estabilidad del vehículo.',
      },
      {
        type: 'li',
        text: '**Equipaje:** Solo se permiten bolsos, morrales o paquetes pequeños que no afecten la maniobrabilidad, el equilibrio ni la visibilidad del conductor.',
      },
      { type: 'h', text: 'Favores, diligencias y entregas en moto' },
      {
        type: 'li',
        text: '**Límites de carga:** Los artículos solicitados para transporte, compra o entrega deben caber de forma segura en el maletero, parrilla o mochila del conductor y no exceder los límites de peso y dimensiones seguros para una motocicleta (10 kg y 40 × 40 × 40 cm).',
      },
      {
        type: 'li',
        text: '**Artículos y solicitudes prohibidas:** No está permitido solicitar favores o envíos que involucren:',
      },
      {
        type: 'li',
        level: 2,
        text: 'Sustancias ilegales, armas, explosivos o materiales inflamables/peligrosos.',
      },
      { type: 'li', level: 2, text: 'Animales vivos.' },
      {
        type: 'li',
        level: 2,
        text: 'Dinero en efectivo de alto valor, joyas, títulos valores o documentos irremplazables (salvo acuerdo expreso y bajo riesgo del usuario).',
      },
      {
        type: 'li',
        level: 2,
        text: 'Compras que requieran suplantación de identidad o trámites estrictamente personales.',
      },
      {
        type: 'li',
        text: '**Verificación:** El conductor tiene derecho a rechazar cualquier paquete abierto, mal empacado o cuyo contenido genere sospecha razonable de incumplir estas políticas.',
      },
    ],
  },
  {
    title: '3. Términos de Pago, Tarifas y Cancelaciones',
    blocks: [
      {
        type: 'li',
        text: '**Tarifas:** El valor estimado del viaje o favor se mostrará antes de confirmar la solicitud y se calcula según la distancia, el tiempo estimado, la complejidad del favor y la demanda del momento.',
      },
      {
        type: 'li',
        text: '**Compras y dinero para favores:** Cuando un favor requiera que el conductor compre un producto, el usuario deberá reembolsar el valor exacto según el recibo o factura, o realizar el pago anticipado por los medios habilitados en la app.',
      },
      {
        type: 'li',
        text: '**Cancelaciones y tiempos de espera:** Las cancelaciones realizadas después de que el conductor haya iniciado el desplazamiento, o los tiempos de espera superiores a 5 minutos en el punto de recogida o entrega, podrán generar un cargo adicional.',
      },
      {
        type: 'li',
        text: '**Objetos perdidos:** Si olvidas un artículo durante un viaje, puedes reportarlo desde la sección de **Soporte** en la aplicación. Facilito hará lo posible por facilitar el contacto con el conductor, pero no asume responsabilidad por la pérdida o daño de objetos olvidados.',
      },
    ],
  },
  {
    id: 'privacy',
    title: '4. Aviso de Privacidad y Protección de Datos',
    blocks: [
      {
        type: 'p',
        text: 'En Facilito respetamos tu privacidad y protegemos tus datos personales conforme a la legislación vigente de protección de datos.',
      },
      { type: 'h', text: 'Datos que recopilamos' },
      {
        type: 'li',
        text: '**Datos de identificación y contacto:** Nombre completo, correo electrónico, número de teléfono y direcciones guardadas (casa, trabajo, puntos frecuentes).',
      },
      {
        type: 'li',
        text: '**Datos de ubicación (GPS):** Recopilamos tu ubicación precisa mientras usas la app para asignar el motociclista más cercano, calcular rutas, hacer seguimiento en tiempo real y brindar soporte en caso de incidentes.',
      },
      {
        type: 'li',
        text: '**Datos de transacciones:** Historial de viajes, favores solicitados, métodos de pago y calificaciones.',
      },
      {
        type: 'li',
        text: '**Mensajes del chat del viaje:** Las conversaciones entre pasajero y conductor se guardan con el viaje. Solo las ven ellos dos y el equipo de Facilito, que puede revisarlas para prevenir abusos, atender reclamos y proteger tu seguridad.',
      },
      {
        type: 'p',
        text: '**Finalidad del tratamiento.** Utilizamos tu información exclusivamente para operar y mejorar el servicio, procesar pagos, prevenir fraudes, atender reportes de soporte o incidentes y cumplir con requerimientos legales. No vendemos tus datos personales a terceros.',
      },
      {
        type: 'p',
        text: `**Tus derechos.** En cualquier momento puedes solicitar el acceso, actualización, rectificación o eliminación de tus datos personales, así como revocar la autorización de uso, escribiendo a ${LEGAL_COMPANY.email} o desde la configuración de tu cuenta.`,
      },
    ],
  },
  {
    title: '5. Seguridad, Reporte de Incidentes y Responsabilidad',
    blocks: [
      {
        type: 'li',
        text: '**Reporte de incidentes:** Si presencias o te ves involucrado en un accidente de tránsito, problema de seguridad o comportamiento inapropiado durante un servicio de Facilito, repórtalo de inmediato a través de la opción **Reportar un incidente** en la sección de Soporte de la app.',
      },
      {
        type: 'li',
        text: '**Limitación de responsabilidad:** Facilito actúa como intermediario tecnológico. En la máxima medida permitida por la ley, Facilito no será responsable por daños indirectos, lucro cesante, retrasos ocasionados por tráfico, condiciones climáticas o fallas de fuerza mayor. Los conductores son responsables de mantener vigente su licencia de conducción, documentación del vehículo y seguros obligatorios (como el SOAT).',
      },
    ],
  },
  {
    title: '6. Propiedad Intelectual',
    blocks: [
      {
        type: 'p',
        text: `Todos los derechos sobre la marca **Facilito**, su logotipo, interfaz gráfica, textos, código fuente y diseños pertenecen exclusivamente a ${LEGAL_COMPANY.name}. Queda prohibida su reproducción, distribución o modificación sin autorización previa y por escrito.`,
      },
    ],
  },
  {
    title: '7. Modificaciones y Contacto Legal',
    blocks: [
      {
        type: 'p',
        text: 'Facilito podrá actualizar estos documentos legales en cualquier momento. Los cambios entrarán en vigor al publicarse en esta página o notificarse a través de la aplicación.',
      },
      {
        type: 'p',
        text: 'Para consultas legales, solicitudes de privacidad o notificaciones oficiales, contáctanos en:',
      },
      { type: 'li', text: `**Razón social:** ${LEGAL_COMPANY.name}` },
      { type: 'li', text: `**Correo legal y de privacidad:** ${LEGAL_COMPANY.email}` },
    ],
  },
];
