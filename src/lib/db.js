// Alt som snakker med databasen ligger her, så resten av koden slipper å
// tenke på Supabase. Hver funksjon kaster en feil hvis noe går galt.
import { supabase } from '../supabase';
import { exPartnersOf } from './people';

const check = ({ data, error }) => {
  if (error) throw new Error(friendlyError(error.message));
  return data;
};

// Gjør de vanligste databasefeilene om til noe forståelig på norsk
const friendlyError = (msg) => {
  const missingColumn = msg.match(/Could not find the '(\w+)' column/);
  if (missingColumn) {
    return `Databasen mangler kolonnen "${missingColumn[1]}". Kjør den nyeste supabase/schema.sql i Supabase (SQL Editor) og prøv igjen.`;
  }
  if (msg.includes('permission denied')) {
    return 'Du har ikke tilgang til dette. Sjekk at supabase/schema.sql er kjørt i Supabase.';
  }
  return msg;
};

// ---------- Innlogging ----------

export const signUp = (email, password) =>
  supabase.auth.signUp({ email, password }).then(check);

export const signIn = (email, password) =>
  supabase.auth.signInWithPassword({ email, password }).then(check);

export const signOut = () => supabase.auth.signOut();

// ---------- Trær ----------

export const getMyTrees = async () =>
  check(await supabase.from('trees').select('*').order('created_at'));

export const createTree = async (name) =>
  check(await supabase.rpc('create_tree', { tree_name: name }));

export const joinTree = async (code) =>
  check(await supabase.rpc('join_tree', { code }));

export const renameTree = async (id, name) =>
  check(await supabase.from('trees').update({ name }).eq('id', id));

export const getMembers = async (treeId) =>
  check(await supabase.from('tree_members').select('*').eq('tree_id', treeId).order('joined_at'));

export const leaveTree = async (treeId, userId) =>
  check(await supabase.from('tree_members').delete().eq('tree_id', treeId).eq('user_id', userId));

// ---------- Personer ----------

export const getPersons = async (treeId) =>
  check(await supabase.from('persons').select('*').eq('tree_id', treeId).order('birth_date', { nullsFirst: false }));

// Lagrer en person (ny eller eksisterende) og holder partner-koblingen
// lik på begge sider: hvis A er samboer med B, er B også samboer med A.
// `ex_partner_ids` (skilt fra) sendes bare med når den er endret.
export const savePerson = async (person, allPersons) => {
  const { id, ...fields } = person;
  fields.updated_at = new Date().toISOString();

  const saved = id
    ? check(await supabase.from('persons').update(fields).eq('id', id).select().single())
    : check(await supabase.from('persons').insert(fields).select().single());

  const before = allPersons.find((p) => p.id === saved.id);
  const oldSpouse = before?.spouse_id;
  const newSpouse = saved.spouse_id;

  if (oldSpouse && oldSpouse !== newSpouse) {
    await supabase.from('persons').update({ spouse_id: null }).eq('id', oldSpouse).eq('spouse_id', saved.id);
  }
  if (newSpouse) {
    // Den nye ektefellen kan ha vært gift med en annen før
    const spouse = allPersons.find((p) => p.id === newSpouse);
    if (spouse?.spouse_id && spouse.spouse_id !== saved.id) {
      await supabase.from('persons').update({ spouse_id: null }).eq('id', spouse.spouse_id);
    }
    check(await supabase.from('persons').update({ spouse_id: saved.id, partner_type: saved.partner_type }).eq('id', newSpouse));
  }
  // Er en skilsmisse fjernet her, må den også fjernes hos den andre
  if (before && fields.ex_partner_ids) {
    const removed = exPartnersOf(before, allPersons).filter((ex) => !fields.ex_partner_ids.includes(ex.id));
    for (const ex of removed) {
      if (!ex.ex_partner_ids?.includes(saved.id)) continue;
      const ids = ex.ex_partner_ids.filter((exId) => exId !== saved.id);
      check(await supabase.from('persons').update({ ex_partner_ids: ids }).eq('id', ex.id));
    }
  }
  return saved;
};

export const deletePerson = async (id) =>
  check(await supabase.from('persons').delete().eq('id', id));

// Lytter på endringer i et tre, så du ser det de andre legger inn med en gang.
// onChange kalles også når koblingen er klar (igjen), for endringer som kom mens
// den var nede, f.eks. mens maskinen sov, blir aldri sendt på nytt.
export const subscribeToTree = (treeId, onChange) => {
  const channel = supabase
    .channel(`tree-${treeId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'persons', filter: `tree_id=eq.${treeId}` }, onChange)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onChange();
    });
  return () => supabase.removeChannel(channel);
};

// Kobler en forelder til et barn som allerede finnes (brukes av "+ Forelder").
export const addParentTo = async ({ id }, parentId) => {
  // Hent barnet på nytt, i tilfelle noen andre nettopp har lagt til en forelder
  const child = check(await supabase.from('persons').select('id, parent1_id, parent2_id').eq('id', id).single());
  const slot = !child.parent1_id ? 'parent1_id' : !child.parent2_id ? 'parent2_id' : null;
  if (!slot) throw new Error('Personen har allerede to foreldre');
  check(await supabase.from('persons').update({ [slot]: parentId }).eq('id', child.id));
};
