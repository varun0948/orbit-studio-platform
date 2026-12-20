import usePublicCollection from './usePublicCollection.js';

export default function useWebsiteSettings() {
    const {data} = usePublicCollection('/api/website-settings', 'Website settings could not be loaded.');
    return data?.content ?? null;
}
