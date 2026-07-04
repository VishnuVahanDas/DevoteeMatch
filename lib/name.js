function normalizeNamePart(value) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ');
}

export function splitDisplayName(displayName, fallbackSurname = '') {
  const normalizedDisplayName = normalizeNamePart(displayName);
  const normalizedSurname = normalizeNamePart(fallbackSurname);

  if (!normalizedDisplayName) {
    return {
      firstName: '',
      surname: normalizedSurname,
    };
  }

  if (normalizedSurname) {
    const suffix = ` ${normalizedSurname}`.toLowerCase();
    let firstName = normalizedDisplayName;

    while (firstName.toLowerCase().endsWith(suffix)) {
      firstName = firstName.slice(0, -normalizedSurname.length - 1).trim();
    }

    if (firstName) {
      return {
        firstName,
        surname: normalizedSurname,
      };
    }
  }

  const parts = normalizedDisplayName.split(' ').filter(Boolean);

  if (parts.length <= 1) {
    return {
      firstName: normalizedDisplayName,
      surname: normalizedSurname,
    };
  }

  return {
    firstName: parts.slice(0, -1).join(' '),
    surname: normalizedSurname || parts[parts.length - 1],
  };
}

export function buildDisplayName(firstName, surname = '') {
  const normalizedFirstName = normalizeNamePart(firstName);
  const normalizedSurname = normalizeNamePart(surname);

  if (!normalizedFirstName) {
    return normalizedSurname;
  }

  if (!normalizedSurname) {
    return normalizedFirstName;
  }

  const suffix = ` ${normalizedSurname}`.toLowerCase();
  if (normalizedFirstName.toLowerCase().endsWith(suffix)) {
    return normalizedFirstName;
  }

  return `${normalizedFirstName} ${normalizedSurname}`;
}
