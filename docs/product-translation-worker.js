let models;
self.addEventListener('message', async ({ data: query }) => {
  try {
    if (!models) {
      self.postMessage({ stage: 'loading' });
      const { env, pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      env.backends.onnx.wasm.numThreads = 1;
      env.backends.onnx.wasm.proxy = false;
      const options = { device: 'wasm', dtype: 'q8' };
      const koreanToEnglish = await pipeline('translation', 'Xenova/opus-mt-ko-en', options);
      const englishToChinese = await pipeline('translation', 'Xenova/opus-mt-en-zh', options);
      models = { koreanToEnglish, englishToChinese };
    }
    self.postMessage({ stage: 'translating' });
    const [pivot] = await models.koreanToEnglish(query, { max_new_tokens: 80, num_beams: 4 });
    const [answer] = await models.englishToChinese(pivot.translation_text, { max_new_tokens: 80, num_beams: 4 });
    self.postMessage({ text: answer.translation_text });
  } catch {
    self.postMessage({ failed: true });
  }
});
