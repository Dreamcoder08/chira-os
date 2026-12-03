import { Type, type Static } from '@sinclair/typebox';

export const Id = Type.String({ format: 'uuid' });
export const PositionSchema = Type.Tuple([
  Type.Number({ minimum: -180, maximum: 180 }),
  Type.Number({ minimum: -90, maximum: 90 }),
]);
export const PolygonSchema = Type.Object(
  {
    type: Type.Literal('Polygon'),
    coordinates: Type.Array(Type.Array(PositionSchema, { minItems: 4 }), {
      minItems: 1,
    }),
  },
  { additionalProperties: false },
);
export const ParcelSchema = Type.Object(
  {
    id: Id,
    name: Type.String({ minLength: 1, maxLength: 100 }),
    producerName: Type.String({ minLength: 1, maxLength: 100 }),
    crop: Type.String({ minLength: 1, maxLength: 100 }),
    hectares: Type.Number({ exclusiveMinimum: 0, maximum: 10000 }),
    location: Type.Object({
      type: Type.Literal('Point'),
      coordinates: PositionSchema,
    }),
    boundary: Type.Optional(Type.Union([PolygonSchema, Type.Null()])),
    assignedTo: Type.String(),
  },
  { additionalProperties: false },
);
export const CreateParcelSchema = Type.Object(
  {
    name: Type.String({ minLength: 1, maxLength: 100 }),
    producerName: Type.String({ minLength: 1, maxLength: 100 }),
    crop: Type.String({ minLength: 1, maxLength: 100 }),
    hectares: Type.Number({ exclusiveMinimum: 0, maximum: 10000 }),
    location: Type.Object({
      type: Type.Literal('Point'),
      coordinates: PositionSchema,
    }),
    boundary: Type.Optional(Type.Union([PolygonSchema, Type.Null()])),
    assignedTo: Type.Optional(Type.String({ minLength: 1 })),
  },
  { additionalProperties: false },
);
export const UpdateParcelSchema = Type.Partial(CreateParcelSchema, {
  additionalProperties: false,
});
export const MemberSchema = Type.Object(
  {
    userId: Type.String(),
    name: Type.String(),
    role: Type.Union([Type.Literal('technician'), Type.Literal('coordinator')]),
  },
  { additionalProperties: false },
);
export const SamplingSchema = Type.Object(
  {
    plantsObserved: Type.Integer({ minimum: 1, maximum: 500 }),
    plantsAffected: Type.Integer({ minimum: 0 }),
  },
  { additionalProperties: false },
);
export const InspectionSchema = Type.Object(
  {
    id: Id,
    parcelId: Id,
    authorId: Type.String(),
    notes: Type.String({ minLength: 1, maxLength: 5000 }),
    biosecurity: Type.Boolean(),
    photoIds: Type.Array(Id, { maxItems: 5, uniqueItems: true }),
    sampling: Type.Optional(Type.Union([SamplingSchema, Type.Null()])),
    status: Type.Union([
      Type.Literal('draft'),
      Type.Literal('submitted'),
      Type.Literal('reviewed'),
    ]),
    version: Type.Integer({ minimum: 1 }),
    observedAt: Type.String({ format: 'date-time' }),
  },
  { additionalProperties: false },
);
export const OperationSchema = Type.Object(
  { operationId: Id, expectedVersion: Type.Integer({ minimum: 0 }) },
  { additionalProperties: false },
);
export const EditInspectionSchema = Type.Composite(
  [
    Type.Omit(InspectionSchema, ['id', 'status', 'version']),
    Type.Pick(OperationSchema, ['operationId', 'expectedVersion']),
  ],
  { additionalProperties: false },
);
export const ReviewSchema = Type.Object(
  {
    operationId: Id,
    expectedVersion: Type.Integer({ minimum: 1 }),
    notes: Type.String({ minLength: 1, maxLength: 5000 }),
    followUp: Type.Boolean(),
  },
  { additionalProperties: false },
);
export const FollowUpStatusSchema = Type.Union([
  Type.Literal('open'),
  Type.Literal('in_progress'),
  Type.Literal('resolved'),
]);
export const UpdateFollowUpSchema = Type.Object(
  {
    status: FollowUpStatusSchema,
    notes: Type.Optional(Type.String({ maxLength: 2000 })),
  },
  { additionalProperties: false },
);
export const ReviewRecordSchema = Type.Object(
  {
    inspectionId: Id,
    notes: Type.String(),
    followUp: Type.Boolean(),
    followUpStatus: FollowUpStatusSchema,
    followUpNotes: Type.Union([Type.String(), Type.Null()]),
    resolvedAt: Type.Union([Type.String(), Type.Null()]),
    createdAt: Type.String(),
  },
  { additionalProperties: false },
);
export const AuditEventSchema = Type.Object(
  {
    id: Id,
    actorId: Type.String(),
    action: Type.String(),
    entityId: Id,
    createdAt: Type.String(),
  },
  { additionalProperties: false },
);
export const SpatialRadarSchema = Type.Object(
  {
    radiusMeters: Type.Number(),
    clusters: Type.Array(
      Type.Object({
        parcelIds: Type.Array(Id),
        minDistanceMeters: Type.Number(),
      }),
    ),
    acceleratingParcels: Type.Array(
      Type.Object({
        parcelId: Id,
        latestRatio: Type.Number(),
        previousRatio: Type.Number(),
        delta: Type.Number(),
      }),
    ),
  },
  { additionalProperties: false },
);
export const ConsentSchema = Type.Object(
  {
    id: Id,
    parcelId: Id,
    producerName: Type.String({ minLength: 1, maxLength: 120 }),
    consentVersion: Type.String({ minLength: 1, maxLength: 40 }),
    recordedBy: Type.String(),
    acceptedAt: Type.String(),
  },
  { additionalProperties: false },
);
export const CreateConsentSchema = Type.Object(
  {
    parcelId: Id,
    producerName: Type.String({ minLength: 1, maxLength: 120 }),
    consentVersion: Type.String({ minLength: 1, maxLength: 40 }),
  },
  { additionalProperties: false },
);
export const IdParams = Type.Object({ id: Id });
export const PhotoParams = Type.Object({ id: Id, photoId: Id });
export type Parcel = Static<typeof ParcelSchema>;
export type Inspection = Static<typeof InspectionSchema>;
export type EditInspectionInput = Static<typeof EditInspectionSchema>;
export type ReviewInput = Static<typeof ReviewSchema>;
export type OperationInput = Static<typeof OperationSchema>;
export type CreateParcelInput = Static<typeof CreateParcelSchema>;
export type UpdateParcelInput = Static<typeof UpdateParcelSchema>;
export type Member = Static<typeof MemberSchema>;
export type Polygon = Static<typeof PolygonSchema>;
export type FollowUpStatus = Static<typeof FollowUpStatusSchema>;
export type UpdateFollowUpInput = Static<typeof UpdateFollowUpSchema>;
export type ReviewRecord = Static<typeof ReviewRecordSchema>;
export type AuditEvent = Static<typeof AuditEventSchema>;
export type SpatialRadar = Static<typeof SpatialRadarSchema>;
export type Consent = Static<typeof ConsentSchema>;
export type CreateConsentInput = Static<typeof CreateConsentSchema>;
