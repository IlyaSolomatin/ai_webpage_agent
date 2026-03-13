export function getTools() {
  const mk = (name: string, description: string, parameters: any) => ({
    type: 'function',
    function: { name, description, parameters }
  });

  return [
    mk('click', 'Click an interactive element identified by agentId.', {
      type: 'object', properties: { agentId: { type: 'string' } }, required: ['agentId']
    }),
    mk('typeText', 'Type text into an input or textarea.', {
      type: 'object',
      properties: { agentId: { type: 'string' }, text: { type: 'string' }, submit: { type: 'boolean' } },
      required: ['agentId', 'text']
    }),
    mk('setValue', 'Set value of input/select/textarea without typing.', {
      type: 'object', properties: { agentId: { type: 'string' }, value: { type: 'string' } }, required: ['agentId', 'value']
    }),
    mk('selectOption', 'Select an option in a <select>.', {
      type: 'object', properties: { agentId: { type: 'string' }, value: { type: 'string' } }, required: ['agentId', 'value']
    }),
    mk('focus', 'Focus the element.', { type: 'object', properties: { agentId: { type: 'string' } }, required: ['agentId'] }),
    mk('blur', 'Blur the element.', { type: 'object', properties: { agentId: { type: 'string' } }, required: ['agentId'] }),
    mk('scrollIntoView', 'Scroll the element into view.', { type: 'object', properties: { agentId: { type: 'string' } }, required: ['agentId'] }),
    mk('readText', 'Read innerText/aria-label/value.', { type: 'object', properties: { agentId: { type: 'string' } }, required: ['agentId'] }),
    mk('waitFor', 'Wait for element state: visible|hidden|enabled|disabled.', {
      type: 'object', properties: { agentId: { type: 'string' }, state: { type: 'string', enum: ['visible','hidden','enabled','disabled'] } }, required: ['agentId','state']
    }),
    mk('submitForm', 'Submit the nearest form of the element or the primary page form.', {
      type: 'object', properties: { agentId: { type: 'string' } }, required: []
    })
  ];
}


