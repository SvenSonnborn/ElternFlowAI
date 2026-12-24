export {
  scanIngredients,
  scanLactose,
  scanLevels,
  scanText,
  scanTitle,
  type ScanLevel,
  type TermMatch,
} from "./classify";
export { fold } from "./fold";
export {
  familyAllergyKind,
  groupByLevel,
  isRecipeSafeForFamily,
  isWarningFinding,
  judgeRecipe,
  judgeWithAllergyState,
  matchedAllergens,
  needsWarning,
  type AllergenFinding,
  type AllergySource,
  type FamilyAllergyState,
  type JudgeableRecipe,
  type RecipeAllergenVerdict,
} from "./judge";
export { ALLERGEN_KEYS, isAllergenKey, type AllergenKey } from "./keys";
export { isStronger, LEVELS, type AllergenLevel } from "./level";
export {
  LACTOSE_INTOLERANCE,
  hasLactoseIntolerance,
  lactoseHint,
  type IntoleranceBearer,
} from "./lactose";
export { mergeAllergies, type AllergyBearer } from "./members";
export {
  ALLERGEN_SPECS,
  isKnownDeclaredCode,
  keysForDeclaredCode,
  type AllergenSpec,
  type MatchMode,
  type Term,
} from "./terms";
