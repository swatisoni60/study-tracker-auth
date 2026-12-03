const $ = (selector) => document.querySelector(selector);

// All reads and writes go through this one function.
async function api(url, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
  return data;
}

// Runs an action, shows any error, then redraws from the database.
async function run(action) {
  $('#message').hidden = true;
  try {
    await action();
    await render();
  } catch (error) {
    // An expired session sends the user back to the sign-in form.
    if (error.status === 401 && !$('#app-view').hidden) showSignIn();
    $('#message').textContent = error.message;
    $('#message').hidden = false;
  }
}

// textContent (never innerHTML) so user input cannot inject HTML.
function element(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function removeButton(label, onclick) {
  return element('button', { type: 'button', className: 'remove', textContent: '✕', ariaLabel: label, onclick });
}

function showSignIn() {
  $('#app-view').hidden = true;
  $('#auth-view').hidden = false;
  // Remove the previous user's data from the page.
  $('#subjects').replaceChildren();
  $('#tasks').replaceChildren();
  $('#task-form select').replaceChildren();
  $('#subject-form').reset();
  $('#task-form').reset();
  $('#who').textContent = '';
}

async function render() {
  let user;
  try {
    user = await api('/api/me');
  } catch (error) {
    if (error.status === 401) return showSignIn();
    throw error;
  }
  $('#who').textContent = `Signed in as ${user.email}`;
  $('#auth-view').hidden = true;
  $('#app-view').hidden = false;
  const [subjects, tasks] = await Promise.all([api('/api/subjects'), api('/api/tasks')]);

  $('#subjects').replaceChildren(...subjects.map((subject) =>
    element('li', {}, subject.name, removeButton(`Delete subject ${subject.name}`, () => {
      if (confirm(`Delete "${subject.name}" and all its tasks?`)) {
        run(() => api(`/api/subjects/${subject.id}`, 'DELETE'));
      }
    }))
  ));

  const select = $('#task-form select');
  const selected = select.value;
  select.replaceChildren(
    element('option', { value: '', textContent: subjects.length ? 'Subject…' : 'Add a subject first' }),
    ...subjects.map((s) => element('option', { value: s.id, textContent: s.name }))
  );
  if (subjects.some((s) => String(s.id) === selected)) select.value = selected;

  const items = tasks.map((task) => {
    const checkbox = element('input', {
      type: 'checkbox',
      checked: Boolean(task.done),
      ariaLabel: `Mark ${task.title} done`,
      onchange: () => run(() => api(`/api/tasks/${task.id}`, 'PATCH', { done: checkbox.checked })),
    });
    return element('li', { className: task.done ? 'done' : '' },
      checkbox,
      element('div', { className: 'info' },
        element('span', { className: 'title', textContent: task.title }),
        element('small', { textContent: task.due_date ? `${task.subject} · due ${task.due_date}` : task.subject })
      ),
      removeButton(`Delete task ${task.title}`, () => run(() => api(`/api/tasks/${task.id}`, 'DELETE')))
    );
  });
  $('#tasks').replaceChildren(
    ...(items.length ? items : [element('li', { className: 'empty', textContent: 'No tasks yet.' })])
  );
}

$('#subject-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  run(async () => {
    await api('/api/subjects', 'POST', { name: form.elements.name.value });
    form.reset();
  });
});

$('#task-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const { title, subject_id, due_date } = form.elements;
  run(async () => {
    await api('/api/tasks', 'POST', {
      title: title.value,
      subject_id: Number(subject_id.value),
      due_date: due_date.value,
    });
    form.reset();
  });
});

$('#auth-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const { email, password } = form.elements;
  run(async () => {
    await api(`/api/${event.submitter?.value || 'login'}`, 'POST', { email: email.value, password: password.value });
    form.reset();
  });
});

$('#logout').addEventListener('click', () => run(() => api('/api/logout', 'POST')));

run(async () => {});
