import { login, runBusinessFlow } from './lib/flow.js';

const targetVUs = Number(__ENV.TARGET_VUS || 5);
if (!Number.isInteger(targetVUs) || targetVUs < 1) {
  throw new Error('TARGET_VUS deve ser um inteiro maior que zero.');
}

export const options = {
  scenarios: {
    closed_workload: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: __ENV.RAMP_UP || '15s', target: targetVUs },
        { duration: __ENV.HOLD || '30s', target: targetVUs },
        { duration: __ENV.RAMP_DOWN || '15s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
    registration_success_rate: ['rate>0.99'],
    business_flow_duration: ['p(95)<2000'],
  },
};

export function setup() {
  return login();
}

export default function (data) {
  runBusinessFlow(data);
}
