// Settings for the amputation model approach. Shared by client and server.

/** where the unused parts of every amputation model wait */
export const AMPUTATION_STASIS = new CFrame(-52, -2, 28);
/** attribute on an amputation model (it has a Humanoid, but it is NOT a character) */
export const AMPUTATION_MODEL = "AmputationModel";
/** attribute on the amputee's own limb: still jointed, but invisible and treated as missing */
export const LIMB_STUB = "LimbStub";
/** attribute on the Torso, bumped whenever a limb is cut or attached */
export const RIG_VERSION = "RigVersion";
/** R6 HipHeight is an offset from the leg length: 0 = normal standing, -2 = torso on the ground */
export const LEGLESS_HIP_HEIGHT = -2;

export const isAmputationModel = (model: Instance | undefined) => model?.GetAttribute(AMPUTATION_MODEL) === true;
