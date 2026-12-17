import React, { useEffect, useState } from 'react';
import { ExternalLink, FileCode2 } from 'lucide-react';

const GistGrid = () => {
    const [gists, setGists] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetch('/api/gists')
            .then(res => res.json())
            .then(data => {
                setGists(Array.isArray(data) ? data : []);
                setLoading(false);
            })
            .catch(err => {
                console.error('Failed to fetch gists', err);
                setLoading(false);
            });
    }, []);

    if (loading) {
        return (
            <div className="flex justify-center items-center min-h-[200px]">
                <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {gists.map((gist, index) => (
                <a
                    key={index}
                    href={gist.GistLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="glass-panel rounded-xl p-5 flex gap-4 hover:border-primary/30 transition-all duration-300 group"
                >
                    <div className="shrink-0 w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-teal-700 dark:text-primary">
                        <FileCode2 size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h3 className="font-bold mb-1 text-gray-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-primary transition-colors flex items-center gap-2">
                            {gist.GistName}
                            <ExternalLink size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                        </h3>
                        <p className="text-gray-600 dark:text-gray-400 text-sm mb-3">{gist.GistSummary}</p>
                        {gist.Tags && gist.Tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                                {gist.Tags.map((tag, i) => (
                                    <span
                                        key={i}
                                        className="px-2 py-0.5 text-xs font-mono rounded-md bg-primary/10 text-teal-700 dark:text-primary/80 border border-primary/20"
                                    >
                                        {tag}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </a>
            ))}
        </div>
    );
};

export default GistGrid;
