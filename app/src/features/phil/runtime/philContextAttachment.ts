export const inferPhilFileKind = (file: File) => {
  if (file.type === 'application/pdf' || file.name.match(/\.pdf$/i)) return 'pdf';
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.includes('sheet') || file.name.match(/\.(csv|xlsx?|xls)$/i)) return 'spreadsheet';
  if (file.type.startsWith('text/') || file.name.match(/\.(txt|md)$/i)) return 'text';
  if (file.name.match(/\.(doc|docx)$/i)) return 'document';
  return 'other';
};
