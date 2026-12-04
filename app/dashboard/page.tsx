import KanBanBoard from '@/client-components/kanban-board';
import { getSession } from '@/lib/auth/auth';
import { Board } from '@/lib/models';
import connectDB from '@/lib/mongoose-db';

import { redirect } from 'next/navigation';
import React from 'react';
export const instant = false; //block navigation until auth is verified before showing any dashboard UI.
const DashBoard = async () => {
  // the follow function can accept "use cache" as it doesn't not get access to header()
  async function getBoardWithCache(userId: string) {
    'use cache'; // this directive is for caching the result of this function, so that it doesn't run again and again for the same userId
    await connectDB();

    const board = await Board.findOne({
      userId: userId,
      name: 'Job Hunt',
    }).populate({
      //populate({ path: 'columns',}) , it loads data which are referenced by keys in columns array
      path: 'columns',
      populate: {
        path: 'jobApplications',
      },
    });
    if (!board) {
      return null;
    }
    const plainBoard = JSON.parse(JSON.stringify(board)); // because only plain object can be passed down
    return plainBoard;
  }
  // checking the link "/dashboard"
  const session = await getSession();
  if (!session?.user) {
    redirect('/sign-in');
  }

  const plainBoard = await getBoardWithCache(session.user.id ?? '');

  //console.log('board', plainBoard);
  return (
    <div className="min-h-screen bg-white">
      <div className="conatiner mx-auto p-6">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-black">{plainBoard.name}</h1>
          <p className="text-gray-600">Track your job applications</p>
        </div>
        <KanBanBoard board={plainBoard} userId={session.user.id} />
      </div>
    </div>
  );
};

export default DashBoard;
