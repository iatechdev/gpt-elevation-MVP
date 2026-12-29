// backend/associations.js
const setupAssociations = () => {
  const User                   = require('./User');
  const Message                = require('./message');
  const MoodLog                = require('./MoodLog');
  const SessionRating          = require('./SessionRating');
  const ClinicalNote           = require('./ClinicalNote');
  const WellnessRecommendation = require('./WellnessRecommendation');
  const TherapistProfile       = require('./TherapistProfile');
  const MatchingRequest        = require('./MatchingRequest');
  const TherapySession         = require('./TherapySession');
  const SessionNote            = require('./SessionNote');
  const EthicManifest          = require('./EthicManifest');
  const PricingPlan            = require('./PricingPlan');
  const PlanRequest            = require('./PlanRequest');
  require('./AiJob');          // ES-85 — worker de análisis de IA (registra el modelo para sync y db:drift)
  require('./SkillCandidate'); // ES-85
  require('./ResumeDelivery'); // ES-471 — «Entrega»: una fila por persona (sin contenido); registra el modelo para sync, db:drift y el registro de derechos de datos
  require('./TalkCorrection'); // ES-542 — confirmar o corregir los resúmenes de la IA en «Hablar»
  require('./TalkPlan'); // ES-540 — «Hablar»: objetivo y contexto de la conversación, una fila por persona
  require('./DeliverySelection'); // ES-534 — «Entrega»: selección de la hoja de vida (solo claves), una fila por persona
  require('./ResumeFact');     // ES-468 — «Lo que entendimos» (registra el modelo para sync, db:drift y el registro de derechos de datos)
  require('./SkillBacking');    // ES-470 — qué evidencia respalda qué habilidad (registra el modelo para sync, db:drift y el registro de derechos de datos)
  require('./SkillLeadership'); // ES-470 — declaración «lidero o enseño esto»
  require('./BackingDraft');    // ES-470 — respaldos propuestos sin confirmar (7 días)
  require('./DirectionSuggestion'); // ES-513 — sugerencias de dirección para la hoja de vida

  User.hasMany(Message);
  Message.belongsTo(User);
  User.hasMany(MoodLog);
  MoodLog.belongsTo(User);
  User.hasMany(SessionRating);
  SessionRating.belongsTo(User);
  User.hasMany(ClinicalNote,             { foreignKey: 'UserId' });
  ClinicalNote.belongsTo(User,           { foreignKey: 'UserId' });
  User.hasMany(WellnessRecommendation,   { foreignKey: 'UserId' });
  WellnessRecommendation.belongsTo(User, { foreignKey: 'UserId' });
  User.hasOne(TherapistProfile,          { foreignKey: 'UserId' });
  TherapistProfile.belongsTo(User,       { foreignKey: 'UserId' });
  User.hasMany(MatchingRequest,          { foreignKey: 'UserId' });
  MatchingRequest.belongsTo(User,        { foreignKey: 'UserId' });

  User.hasMany(TherapySession, { foreignKey: 'therapistId', as: 'therapistSessions' });
  User.hasMany(TherapySession, { foreignKey: 'patientId',   as: 'patientSessions'   });
  TherapySession.belongsTo(User, { foreignKey: 'therapistId', as: 'therapist' });
  TherapySession.belongsTo(User, { foreignKey: 'patientId',   as: 'patient'   });
  TherapySession.hasMany(SessionNote, { foreignKey: 'sessionId' });
  SessionNote.belongsTo(TherapySession, { foreignKey: 'sessionId' });

  // Manifiesto Ético
  User.hasMany(EthicManifest, { foreignKey: 'uploadedBy', as: 'manifests' });
  EthicManifest.belongsTo(User, { foreignKey: 'uploadedBy', as: 'uploader' });

  // HU-077 — Planes de precios
  PricingPlan.hasMany(User,       { foreignKey: 'planId', as: 'planUsers' });
  User.belongsTo(PricingPlan,     { foreignKey: 'planId', as: 'plan' });

  // HU-077 — Solicitudes de plan
  User.hasMany(PlanRequest,       { foreignKey: 'userId', as: 'planRequests' });
  PlanRequest.belongsTo(User,     { foreignKey: 'userId', as: 'requester' });
  PricingPlan.hasMany(PlanRequest, { foreignKey: 'planId', as: 'requests' });
  PlanRequest.belongsTo(PricingPlan, { foreignKey: 'planId', as: 'plan' });
  // quien resolvió la solicitud
  User.hasMany(PlanRequest,       { foreignKey: 'resolvedBy', as: 'resolvedRequests' });
  PlanRequest.belongsTo(User,     { foreignKey: 'resolvedBy', as: 'resolver' });

  console.log('✅ Asociaciones configuradas.');
};

module.exports = setupAssociations;