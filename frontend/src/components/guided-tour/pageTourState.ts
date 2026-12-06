export interface PageTourEligibility {
  enabled: boolean;
  completed: boolean;
  dismissed: boolean;
  ready: boolean;
  blocked: boolean;
  alreadyOffered: boolean;
}

export function shouldOfferPageTour(state: PageTourEligibility) {
  return state.enabled && !state.completed && !state.dismissed && state.ready
    && !state.blocked && !state.alreadyOffered;
}

