// Fake the Supabase client inside an isolated browser. No production accounts or writes.
function installFixture() {
  window.supabase = {
    createClient() {
      const user = { id: '00000000-0000-4000-8000-000000000001', is_anonymous: true },
        session = { user };
      const ok = (data) => Promise.resolve({ data, error: null });
      const listeners = new Set();
      const testGroups = new Map();
      window.testResetTargets = [];
      window.testPasswordAttempts = 0;
      window.testSignOut = () => {
        session.user = user;
        for (const listener of listeners) listener('SIGNED_OUT', null);
      };
      window.testRecovery = () => {
        session.user = { ...user, is_anonymous: false, email: 'pilot@example.invalid',
          email_confirmed_at: '2026-01-01T00:00:00Z' };
        for (const listener of listeners) listener('PASSWORD_RECOVERY', session);
      };
      window.testVotes = window.savedTestVotes || [];
      window.testCalls = [];
      window.testPrivacyRows = [];
      window.testUsageWrites = [];
      window.testPrivacyFailure = false;
      window.failVote = false;
      return {
        auth: {
          getSession: () => ok({ session }),
          signInAnonymously: () => ok({ session }),
          onAuthStateChange(listener) {
            listeners.add(listener);
            return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } };
          },
          resetPasswordForEmail(email, options) {
            window.testResetTargets.push(options.redirectTo);
            return ok({});
          },
          async getUser() {
            const userAtRequest = window.testExpired ? null : session.user;
            await window.testGetUserGate;
            return ok({ user: userAtRequest });
          },
          async updateUser({ password }) {
            if (!password) throw Error('Missing synthetic password');
            if (++window.testPasswordAttempts === 1) return { error: { code: 'weak_password' } };
            return ok({ user: session.user });
          },
        },
        from(table) {
          const q = {
            select() {
              return q;
            },
            eq() {
              return q;
            },
            order() {
              return q;
            },
            limit() {
              return q;
            },
            async then(resolve) {
              if (table === 'secure_votes') {
                await window.testLoadGate;
                if (window.failLoad)
                  return resolve({ data: null, error: { message: 'Synthetic read failure' } });
              }
              return ok(table === 'secure_votes' ? window.testVotes : table === 'privacy_requests' ? window.testPrivacyRows : []).then(resolve);
            },
            upsert(v) {
              window.testCalls.push({ table, v });
              if (window.failVote)
                return Promise.resolve({ data: null, error: { message: 'Synthetic network error' } });
              window.testVotes.push({ ...v, created_at: new Date().toISOString() });
              return ok(null);
            },
            async insert(v) {
              if (table === 'privacy_requests') {
                await window.testPrivacyGate;
                if (window.testPrivacyFailure) return {data:null,error:{message:'Synthetic request failure'}};
                if (window.testPrivacyRows.some(r=>r.request_kind===v.request_kind)) return {data:null,error:{code:'23505'}};
                window.testPrivacyRows.push({id:'test-request-'+(window.testPrivacyRows.length+1),request_kind:v.request_kind,status:'pending',created_at:new Date().toISOString()});
              }
              if(table==='optional_usage_days') window.testUsageWrites.push(v.event_kind);
              return ok(null);
            },
          };
          return q;
        },
        async rpc(name, args) {
          window.testCalls.push({ name, args });
          if (name === 'vote_totals') {
            await window.testTotalsGate;
            if(window.testTotalsFailure) return {data:null,error:{message:'Synthetic totals unavailable'}};
            if(window.testVoteTotals) return ok(window.testVoteTotals);
          }
          if (name === 'kafa_group_v1') {
            if (args.p_action === 'list') return ok([...testGroups.values()].map(({id,label})=>({id,label})));
            if (args.p_action === 'create') {
              const group = {
                status: 'waiting',
                id: args.p_id,
                label: args.p_label,
                count: 1,
                owner: true,
                expires_at: '2030-01-01',
              }; testGroups.set(group.id,group); return ok(group);
            }
            if (args.p_action === 'get')
              return ok(testGroups.get(args.p_id)||{ status: 'join', label: 'Synthetic invitation', full: false });
            if (args.p_action === 'join')
              return ok({
                status: 'ready',
                id: args.p_id,
                label: 'Synthetic invitation',
                count: 3,
                owner: false,
                expires_at: '2030-01-01',
                score: 80,
                people: [{ nickname: 'Test member', self: true }, { nickname: 'A' }, { nickname: 'B' }],
                pairs: [
                  { a: 'Test member', b: 'A', score: 80 },
                  { a: 'Test member', b: 'B', score: 70 },
                  { a: 'A', b: 'B', score: 90 },
                ],
              });
          }
          if (name === 'kafa_get_invite' && window.testInvite)
            return ok(window.testInvite);
          if (name === 'kafa_story_finish')
            return ok({ status: 'completed', same_count: 8, insights: {} });
          return ok([]);
        },
      };
    },
  };
}
const mock = '(' + installFixture.toString() + ')();';
module.exports = { mock };
