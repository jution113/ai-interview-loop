const form = document.querySelector('#setup');
const application = document.querySelector('#application');
const research = document.querySelector('#research');
const portfolio = document.querySelector('#portfolio');
const requiredFiles = [application, research];

let submitted = false;

function showError(field, invalid) {
  const error = document.getElementById(`${field.id}-error`);
  error.hidden = !invalid;
  if (invalid) {
    field.setAttribute('aria-invalid', 'true');
  } else {
    field.removeAttribute('aria-invalid');
  }
}

function validateSetup() {
  const missing = requiredFiles.filter(field => field.files.length === 0);
  for (const field of requiredFiles) {
    showError(field, missing.includes(field));
  }
  return missing[0];
}

for (const field of [...requiredFiles, portfolio]) {
  const list = document.getElementById(`${field.id}-files`);
  field.addEventListener('change', () => {
    list.replaceChildren(...Array.from(field.files, (file, index) => {
      const item = document.createElement('li');
      const filename = document.createElement('span');
      filename.textContent = file.name;

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'setup-file-remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `${file.name} 삭제`);
      remove.addEventListener('click', () => {
        const remaining = new DataTransfer();
        Array.from(field.files).forEach((selected, position) => {
          if (position !== index) remaining.items.add(selected);
        });
        field.files = remaining.files;
        field.dispatchEvent(new Event('change'));
        const next = list.querySelectorAll('button');
        (next[index] ?? next[index - 1] ?? field).focus();
      });
      item.append(filename, remove);
      return item;
    }));
    if (submitted) validateSetup();
  });
}

form.addEventListener('submit', event => {
  submitted = true;
  const invalidField = validateSetup();
  if (invalidField) {
    event.preventDefault();
    invalidField.focus();
  }
});

form.noValidate = true;
